import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { INTEGRATION_DB_PORT, INTEGRATION_DB_URL } from "./constants.js";

/**
 * Starts an in-memory Postgres (PGlite) on a local port, recreates the
 * Supabase API roles with Supabase's default grants, and applies the real
 * migrations with `prisma migrate deploy`. Nothing leaves this machine.
 */
export default async function setup() {
  const db = await PGlite.create();
  await db.exec(`
    CREATE ROLE anon NOLOGIN;
    CREATE ROLE authenticated NOLOGIN;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated;
  `);

  const server = new PGLiteSocketServer({
    db,
    port: INTEGRATION_DB_PORT,
    host: "127.0.0.1",
    maxConnections: 20
  });
  await server.start();

  // Must be async: the PGlite server runs in this process and has to keep
  // answering while the migration engine connects to it.
  await promisify(execFile)(
    process.execPath,
    ["node_modules/prisma/build/index.js", "migrate", "deploy"],
    {
      env: {
        ...process.env,
        DATABASE_URL: INTEGRATION_DB_URL,
        DIRECT_URL: INTEGRATION_DB_URL,
        DATABASE_SSL_CA_FILE: ""
      }
    }
  );

  return async () => {
    await server.stop();
    await db.close();
  };
}
