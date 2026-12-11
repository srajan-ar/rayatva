import { getPrismaClient } from "../../database/prisma.js";
import { HttpError } from "../../errors/http-error.js";
import type { AuthIdentity, AuthenticatedUser } from "./auth.types.js";

/**
 * Maps a verified identity to an application user, creating a STUDENT on
 * first sign-in. Roles are never taken from the token: ADMIN must be granted
 * in the database by an operator.
 */
export async function resolveUser(identity: AuthIdentity): Promise<AuthenticatedUser> {
  const prisma = getPrismaClient();
  if (!prisma) {
    throw new HttpError(503, "Service is temporarily unavailable");
  }

  try {
    return await prisma.user.upsert({
      where: { authUserId: identity.authUserId },
      create: { authUserId: identity.authUserId, email: identity.email },
      update: {},
      select: { id: true, authUserId: true, role: true }
    });
  } catch {
    throw new HttpError(503, "Service is temporarily unavailable");
  }
}
