export type UserRole = "STUDENT" | "ADMIN";

/** Identity proven by a verified access token. */
export interface AuthIdentity {
  authUserId: string;
  email: string | null;
}

/** Application user attached to an authenticated request. */
export interface AuthenticatedUser {
  id: string;
  authUserId: string;
  role: UserRole;
}

export interface AccessTokenVerifier {
  /** Resolves the identity, or throws InvalidAccessTokenError. */
  verify(token: string): Promise<AuthIdentity>;
}

export class InvalidAccessTokenError extends Error {
  constructor() {
    super("Invalid access token");
    this.name = "InvalidAccessTokenError";
  }
}
