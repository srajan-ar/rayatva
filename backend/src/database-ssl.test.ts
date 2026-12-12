import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseEnvironment } from "./config/env.js";
import { buildPgConnectionConfig, isSupabaseHost, loadDatabaseCa } from "./database/ssl.js";

const pooler = "postgresql://postgres.ref:secret@aws-2-us-east-1.pooler.supabase.com:5432/postgres";
const committedCa = readFileSync("certs/supabase-prod-ca-2021.crt", "utf8");

describe("buildPgConnectionConfig", () => {
  it("verifies the server against the supplied CA with hostname checks", () => {
    const config = buildPgConnectionConfig(pooler, "CA-PEM");
    expect(config.ssl).toEqual({ ca: "CA-PEM", rejectUnauthorized: true });
  });

  it("removes URL SSL parameters that node-postgres would let override the CA", () => {
    const config = buildPgConnectionConfig(
      `${pooler}?sslmode=no-verify&sslrootcert=/tmp/x&connection_limit=5`,
      "CA-PEM"
    );
    const url = new URL(config.connectionString);
    expect(url.searchParams.has("sslmode")).toBe(false);
    expect(url.searchParams.has("sslrootcert")).toBe(false);
    expect(url.searchParams.get("connection_limit")).toBe("5");
  });

  it("never connects to a remote host in plaintext when no TLS settings are given", () => {
    expect(buildPgConnectionConfig(pooler, null).ssl).toEqual({ rejectUnauthorized: true });
  });

  it("leaves explicit sslmode and local databases to the connection string", () => {
    expect(buildPgConnectionConfig(`${pooler}?sslmode=verify-full`, null).ssl).toBeUndefined();
    expect(buildPgConnectionConfig("postgresql://u:p@localhost:5432/db", null).ssl).toBeUndefined();
  });
});

describe("loadDatabaseCa", () => {
  it("loads the committed Supabase root CA file", () => {
    expect(loadDatabaseCa({ caFile: "certs/supabase-prod-ca-2021.crt" })).toContain(
      "BEGIN CERTIFICATE"
    );
  });

  it("accepts inline PEM with escaped newlines and base64 PEM", () => {
    const escaped = committedCa.trim().replace(/\n/g, "\\n");
    expect(loadDatabaseCa({ caPem: escaped })).toBe(committedCa.trim());
    const base64 = Buffer.from(committedCa).toString("base64");
    expect(loadDatabaseCa({ caPem: base64 })).toBe(committedCa);
  });

  it("returns null when nothing is configured", () => {
    expect(loadDatabaseCa({})).toBeNull();
  });
});

describe("Supabase TLS environment validation", () => {
  const productionBase = {
    NODE_ENV: "production",
    FRONTEND_URL: "https://rayatva.example.com",
    TRUST_PROXY: "1",
    DATABASE_URL: pooler,
    DIRECT_URL: pooler
  };

  it("detects Supabase hosts", () => {
    expect(isSupabaseHost(pooler)).toBe(true);
    expect(isSupabaseHost("postgresql://u:p@db.ref.supabase.co:5432/postgres")).toBe(true);
    expect(isSupabaseHost("postgresql://u:p@db.example.com:5432/postgres")).toBe(false);
  });

  it("requires a database CA for Supabase in production", () => {
    expect(() => parseEnvironment(productionBase)).toThrow(/DATABASE_SSL_CA_FILE/);
    expect(
      parseEnvironment({
        ...productionBase,
        DATABASE_SSL_CA_FILE: "certs/supabase-prod-ca-2021.crt"
      }).DATABASE_SSL_CA_FILE
    ).toBe("certs/supabase-prod-ca-2021.crt");
  });
});
