import { vi } from "vitest";
import type { AuthenticatedUser } from "../services/auth/auth.types.js";

/**
 * Test helper: tokens of the form "user.<id>.<role>" resolve to that user.
 * Use together with vi.mock of the verifier and user service modules.
 */
export function tokenFor(user: AuthenticatedUser): string {
  return `Bearer user.${user.id}.${user.role}`;
}

export const testVerifier = {
  verify: vi.fn(async (token: string) => {
    const [kind, id] = token.split(".");
    if (kind !== "user" || !id) {
      const { InvalidAccessTokenError } = await import("../services/auth/auth.types.js");
      throw new InvalidAccessTokenError();
    }
    return { authUserId: token, email: null };
  })
};

export async function resolveTestUser(identity: {
  authUserId: string;
}): Promise<AuthenticatedUser> {
  const [, id, role] = identity.authUserId.split(".");
  return { id, authUserId: identity.authUserId, role: role as AuthenticatedUser["role"] };
}

export const admin: AuthenticatedUser = { id: "admin1", authUserId: "a1", role: "ADMIN" };
export const student: AuthenticatedUser = { id: "student1", authUserId: "s1", role: "STUDENT" };
