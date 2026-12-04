import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";
import { env } from "../config/env.js";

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

  const adapter = new PrismaPg({
    connectionString: databaseUrl
  });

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
