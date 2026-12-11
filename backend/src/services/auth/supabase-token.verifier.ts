import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";
import { env } from "../../config/env.js";
import {
  InvalidAccessTokenError,
  type AccessTokenVerifier,
  type AuthIdentity
} from "./auth.types.js";

export interface SupabaseVerifierConfig {
  supabaseUrl: string;
  audience: string;
  /** Override the key source (used by tests). */
  keySource?: JWTVerifyGetKey;
}

/**
 * Verifies Supabase Auth access tokens signed with the project's asymmetric
 * JWT signing keys (published at /auth/v1/.well-known/jwks.json). Legacy
 * HS256 shared-secret tokens are intentionally not accepted.
 */
export class SupabaseTokenVerifier implements AccessTokenVerifier {
  private readonly issuer: string;
  private readonly keySource: JWTVerifyGetKey;

  constructor(private readonly config: SupabaseVerifierConfig) {
    const base = config.supabaseUrl.replace(/\/+$/, "");
    this.issuer = `${base}/auth/v1`;
    this.keySource =
      config.keySource ?? createRemoteJWKSet(new URL(`${this.issuer}/.well-known/jwks.json`));
  }

  async verify(token: string): Promise<AuthIdentity> {
    try {
      const { payload } = await jwtVerify(token, this.keySource, {
        issuer: this.issuer,
        audience: this.config.audience,
        algorithms: ["ES256", "RS256", "EdDSA"],
        requiredClaims: ["sub", "exp"]
      });

      if (typeof payload.sub !== "string" || payload.sub.length === 0 || payload.sub.length > 255) {
        throw new InvalidAccessTokenError();
      }
      // Anonymous Supabase sessions are not accounts and cannot hold entitlements.
      if (payload["is_anonymous"] === true) {
        throw new InvalidAccessTokenError();
      }

      return {
        authUserId: payload.sub,
        email: typeof payload["email"] === "string" ? payload["email"].slice(0, 254) : null
      };
    } catch {
      throw new InvalidAccessTokenError();
    }
  }
}

let cachedVerifier: AccessTokenVerifier | null = null;

/** Returns the configured verifier, or null when authentication is not configured. */
export function getAccessTokenVerifier(): AccessTokenVerifier | null {
  if (env.AUTH_PROVIDER !== "supabase" || !env.SUPABASE_URL) return null;
  cachedVerifier ??= new SupabaseTokenVerifier({
    supabaseUrl: env.SUPABASE_URL,
    audience: env.SUPABASE_JWT_AUDIENCE
  });
  return cachedVerifier;
}
