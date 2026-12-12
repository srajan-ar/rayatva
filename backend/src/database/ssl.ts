import { readFileSync } from "node:fs";
import { isAbsolute, resolve } from "node:path";

const SSL_URL_PARAMS = ["sslmode", "sslrootcert", "sslcert", "sslkey", "ssl", "uselibpqcompat"];
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

export interface DatabaseTlsSettings {
  /** PEM text of the CA that signs the database server certificate. */
  caPem?: string;
  /** Path to a PEM CA file, relative to the backend directory. */
  caFile?: string;
}

/** Loads the database CA from inline PEM (raw or base64) or from a file. */
export function loadDatabaseCa(
  settings: DatabaseTlsSettings,
  baseDir = process.cwd()
): string | null {
  if (settings.caPem) {
    const value = settings.caPem.replace(/\\n/g, "\n").trim();
    return value.includes("-----BEGIN CERTIFICATE-----")
      ? value
      : Buffer.from(value, "base64").toString("utf8");
  }
  if (settings.caFile) {
    const path = isAbsolute(settings.caFile) ? settings.caFile : resolve(baseDir, settings.caFile);
    return readFileSync(path, "utf8");
  }
  return null;
}

export interface PgConnectionConfig {
  connectionString: string;
  ssl?: { ca?: string; rejectUnauthorized: true };
}

/**
 * Builds the node-postgres config. Remote connections always use TLS with
 * full certificate and hostname verification; verification is never
 * disabled. node-postgres lets SSL parameters in the URL override the
 * explicit `ssl` option, so they are removed when a CA is supplied.
 */
export function buildPgConnectionConfig(
  connectionString: string,
  ca: string | null
): PgConnectionConfig {
  const url = new URL(connectionString);

  if (ca) {
    for (const param of SSL_URL_PARAMS) url.searchParams.delete(param);
    return { connectionString: url.toString(), ssl: { ca, rejectUnauthorized: true } };
  }

  if (url.searchParams.has("sslmode") || LOCAL_HOSTS.has(url.hostname)) {
    // Explicit sslmode (pg treats require/verify-ca as verify-full) or a local database.
    return { connectionString };
  }

  // Remote database without TLS settings: require TLS verified against the system CAs
  // rather than silently connecting in plaintext.
  return { connectionString, ssl: { rejectUnauthorized: true } };
}

export function isSupabaseHost(connectionString: string | undefined): boolean {
  if (!connectionString) return false;
  try {
    const host = new URL(connectionString).hostname;
    return host.endsWith(".supabase.com") || host.endsWith(".supabase.co");
  } catch {
    return false;
  }
}
