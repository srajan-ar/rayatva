import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const dir = "prisma/migrations";
const migrations = readdirSync(dir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => ({
    name: entry.name,
    sql: readFileSync(join(dir, entry.name, "migration.sql"), "utf8")
  }));

describe("database migrations", () => {
  it("exist", () => {
    expect(migrations.length).toBeGreaterThan(0);
  });

  // Supabase exposes the public schema through its Data API; every table must
  // have RLS enabled so the anon/authenticated roles cannot read or write it.
  it.each(migrations)("$name enables RLS on every table it creates", ({ sql }) => {
    const created = [...sql.matchAll(/CREATE TABLE "([^"]+)"/g)].map((match) => match[1]);
    for (const table of created) {
      expect(sql).toContain(`ALTER TABLE "${table}" ENABLE ROW LEVEL SECURITY;`);
    }
  });
});
