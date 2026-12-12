import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const dir = "prisma/migrations";
const migrations = readdirSync(dir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort()
  .map((name) => ({ name, sql: readFileSync(join(dir, name, "migration.sql"), "utf8") }));

/** Schema statements only: drops comments, the RLS lockdown and DO blocks. */
function statements(sql: string): string[] {
  return sql
    .replace(/DO \$\$[\s\S]*?\$\$;/g, "")
    .split("\n")
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n")
    .split(";")
    .map((statement) => statement.replace(/\s+/g, " ").trim())
    .filter(
      (statement) =>
        statement.length > 0 &&
        !statement.includes("ROW LEVEL SECURITY") &&
        !statement.startsWith("CREATE SCHEMA")
    );
}

describe("database migrations", () => {
  it("exist and are ordered: enquiry/notifications before the learning platform", () => {
    expect(migrations.map((migration) => migration.name)).toEqual([
      "20261212000000_enquiry_notifications",
      "20261212000100_learning_platform"
    ]);
  });

  it("together produce exactly the current Prisma schema", () => {
    const out = join(mkdtempSync(join(tmpdir(), "rayatva-migrate-")), "expected.sql");
    execFileSync(
      process.execPath,
      [
        "node_modules/prisma/build/index.js",
        "migrate",
        "diff",
        "--from-empty",
        "--to-schema",
        "prisma/schema.prisma",
        "--script",
        "-o",
        out
      ],
      { stdio: "pipe" }
    );
    const expected = statements(readFileSync(out, "utf8")).sort();
    const actual = migrations.flatMap((migration) => statements(migration.sql)).sort();
    expect(actual).toEqual(expected);
  }, 60_000);

  it("contain no destructive statements", () => {
    for (const { sql } of migrations) {
      expect(sql).not.toMatch(
        /\bDROP\b|\bTRUNCATE\b|\bDELETE\s+FROM\b|\bALTER\s+COLUMN\b|\bRENAME\b/i
      );
    }
  });

  it("keep the learning migration independent of the enquiry tables", () => {
    const learning = migrations[1].sql;
    expect(learning).not.toMatch(/"Enquiry"|"NotificationOutbox"/);
  });

  // Supabase exposes the public schema through its Data API; every table must
  // have RLS enabled so the anon/authenticated roles cannot read or write it.
  it.each(migrations)("$name enables RLS on every table it creates", ({ sql }) => {
    const created = [...sql.matchAll(/CREATE TABLE "([^"]+)"/g)].map((match) => match[1]);
    expect(created.length).toBeGreaterThan(0);
    for (const table of created) {
      expect(sql).toContain(`ALTER TABLE "${table}" ENABLE ROW LEVEL SECURITY;`);
      expect(sql).toMatch(new RegExp(`REVOKE ALL ON TABLE [^;]*"${table}"[^;]*FROM anon;`));
      expect(sql).toMatch(
        new RegExp(`REVOKE ALL ON TABLE [^;]*"${table}"[^;]*FROM authenticated;`)
      );
    }
  });
});
