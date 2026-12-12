import { createRemoteJWKSet, errors, jwtVerify, type JWTVerifyGetKey } from "jose";
import { env } from "../../config/env.js";
import {
  AuthUnavailableError,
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
    let payload;
    try {
      ({ payload } = await jwtVerify(token, this.keySource, {
        issuer: this.issuer,
        audience: this.config.audience,
        algorithms: ["ES256", "RS256", "EdDSA"],
        requiredClaims: ["sub", "exp"],
        clockTolerance: 30
      }));
    } catch (error) {
      throw isKeySourceFailure(error) ? new AuthUnavailableError() : new InvalidAccessTokenError();
    }

    if (typeof payload.sub !== "string" || payload.sub.length === 0 || payload.sub.length > 255) {
      throw new InvalidAccessTokenError();
    }
    // Only signed-in user sessions: anonymous sessions cannot hold entitlements.
    if (payload["role"] !== "authenticated" || payload["is_anonymous"] === true) {
      throw new InvalidAccessTokenError();
    }

    return {
      authUserId: payload.sub,
      email:
        typeof payload["email"] === "string" && payload["email"].length > 0
          ? payload["email"].slice(0, 254).toLowerCase()
          : null
    };
  }
}

/** JWKS endpoint unreachable or broken: a service problem, not a bad token. */
function isKeySourceFailure(error: unknown): boolean {
  if (error instanceof errors.JWKSTimeout || error instanceof errors.JWKSInvalid) return true;
  // jose reports a non-200 or unparseable JWKS response as the base JOSEError;
  // token problems (expired, bad signature, unknown kid, wrong claims) use subclasses.
  if (error instanceof errors.JOSEError) return error.constructor === errors.JOSEError;
  // Network failures from fetch are not JOSE errors.
  return true;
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
