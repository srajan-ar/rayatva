import { requirePrismaClient } from "../../database/prisma.js";
import { HttpError } from "../../errors/http-error.js";
import type { AuthIdentity, AuthenticatedUser } from "./auth.types.js";

/**
 * Maps a verified identity to an application user, creating a STUDENT on
 * first sign-in. Roles are never taken from the token: ADMIN must be granted
 * in the database by an operator.
 */
export async function resolveUser(identity: AuthIdentity): Promise<AuthenticatedUser> {
  const prisma = requirePrismaClient();
  const select = { id: true, authUserId: true, role: true, email: true } as const;

  try {
    let user = await prisma.user.findUnique({ where: { authUserId: identity.authUserId }, select });

    if (!user) {
      try {
        user = await prisma.user.create({
          data: { authUserId: identity.authUserId, email: identity.email },
          select
        });
      } catch (error) {
        // A concurrent first request created the user; use that row.
        if ((error as { code?: string }).code !== "P2002") throw error;
        user = await prisma.user.findUniqueOrThrow({
          where: { authUserId: identity.authUserId },
          select
        });
      }
    } else if (identity.email && identity.email !== user.email) {
      // Keep the email current (used by admin enrolment grants). Role is never touched.
      user = await prisma.user.update({
        where: { id: user.id },
        data: { email: identity.email },
        select
      });
    }

    return { id: user.id, authUserId: user.authUserId, role: user.role };
  } catch {
    throw new HttpError(503, "Service is temporarily unavailable");
  }
}
