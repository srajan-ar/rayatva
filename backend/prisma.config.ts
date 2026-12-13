import "dotenv/config";
import { isAbsolute, resolve } from "node:path";
import { defineConfig } from "prisma/config";

const SSL_URL_PARAMS = ["sslmode", "sslrootcert", "sslcert", "sslkey", "sslaccept", "ssl"];

/**
 * URL for Prisma CLI commands (migrate, diff). The schema engine verifies TLS
 * from URL parameters: `sslcert` is the server CA and `sslaccept=strict`
 * rejects untrusted certificates. Verification is never disabled.
 */
function migrationUrl(): string | undefined {
  const raw = process.env["DIRECT_URL"] || process.env["DATABASE_URL"];
  const caFile = process.env["DATABASE_SSL_CA_FILE"];
  if (!raw || !caFile) return raw;

  const url = new URL(raw);
  if (["localhost", "127.0.0.1", "::1", "[::1]"].includes(url.hostname)) return raw;

  for (const param of SSL_URL_PARAMS) url.searchParams.delete(param);
  url.searchParams.set("sslmode", "require");
  // The schema engine cannot read Windows backslash paths here; use forward slashes.
  const caPath = (isAbsolute(caFile) ? caFile : resolve(import.meta.dirname, caFile)).replace(
    /\\/g,
    "/"
  );
  url.searchParams.set("sslcert", caPath);
  url.searchParams.set("sslaccept", "strict");
  // The first connection through the Supabase pooler after a pause can exceed
  // the engine's 5 s default and surface as a misleading P1001.
  if (!url.searchParams.has("connect_timeout")) url.searchParams.set("connect_timeout", "30");
  return url.toString();
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations"
  },
  datasource: {
    url: migrationUrl()
  }
});
