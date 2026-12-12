import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";
import { env } from "../config/env.js";
import { HttpError } from "../errors/http-error.js";
import { buildPgConnectionConfig, loadDatabaseCa } from "./ssl.js";

const globalForPrisma = globalThis as unknown as {
  rayatvaPrisma?: PrismaClient;
};

export function getPrismaClient(): PrismaClient | null {
  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl) {
    return null;
  }

  if (globalForPrisma.rayatvaPrisma) {
    return globalForPrisma.rayatvaPrisma;
  }

  const ca = loadDatabaseCa({ caPem: env.DATABASE_SSL_CA, caFile: env.DATABASE_SSL_CA_FILE });
  const adapter = new PrismaPg(buildPgConnectionConfig(databaseUrl, ca));

  const client = new PrismaClient({ adapter });

  globalForPrisma.rayatvaPrisma = client;

  return client;
}

export async function checkDatabaseConnection(): Promise<boolean> {
  const client = getPrismaClient();
  if (!client) return false;

  await client.$queryRaw`SELECT 1`;
  return true;
}

export async function disconnectPrisma(): Promise<void> {
  if (globalForPrisma.rayatvaPrisma) {
    await globalForPrisma.rayatvaPrisma.$disconnect();
  }
}

/** Returns the Prisma client or throws a sanitised 503 when the database is not configured. */
export function requirePrismaClient(): PrismaClient {
  const client = getPrismaClient();
  if (!client) {
    throw new HttpError(503, "Service is temporarily unavailable");
  }
  return client;
}
