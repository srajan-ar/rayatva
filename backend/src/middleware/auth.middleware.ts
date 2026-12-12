import type { NextFunction, Request, Response } from "express";
import { HttpError } from "../errors/http-error.js";
import { getAccessTokenVerifier } from "../services/auth/supabase-token.verifier.js";
import { resolveUser } from "../services/auth/user.service.js";
import {
  AuthUnavailableError,
  InvalidAccessTokenError,
  type AuthenticatedUser,
  type UserRole
} from "../services/auth/auth.types.js";

function readBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header) return null;
  const match = /^Bearer ([A-Za-z0-9._~+/=-]{1,8192})$/.exec(header.trim());
  return match ? match[1] : null;
}

/**
 * Requires a verified access token. Fails closed: when no auth provider is
 * configured every protected route answers 503 instead of becoming public.
 */
export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const verifier = getAccessTokenVerifier();
  if (!verifier) {
    next(new HttpError(503, "Authentication is not configured"));
    return;
  }

  const token = readBearerToken(req);
  if (!token) {
    res.setHeader("WWW-Authenticate", "Bearer");
    next(new HttpError(401, "Authentication required"));
    return;
  }

  try {
    const identity = await verifier.verify(token);
    res.locals.user = await resolveUser(identity);
    next();
  } catch (error) {
    if (error instanceof InvalidAccessTokenError) {
      res.setHeader("WWW-Authenticate", 'Bearer error="invalid_token"');
      next(new HttpError(401, "Authentication required"));
      return;
    }
    if (error instanceof AuthUnavailableError) {
      next(new HttpError(503, "Authentication is temporarily unavailable"));
      return;
    }
    next(
      error instanceof HttpError ? error : new HttpError(503, "Service is temporarily unavailable")
    );
  }
}

export function requireRole(role: UserRole) {
  return (_req: Request, res: Response, next: NextFunction): void => {
    const user = res.locals.user;
    if (!user) {
      next(new HttpError(401, "Authentication required"));
      return;
    }
    if (user.role !== role) {
      next(new HttpError(403, "You do not have permission to perform this action"));
      return;
    }
    next();
  };
}

/** Reads the authenticated user set by requireAuth. */
export function currentUser(res: Response): AuthenticatedUser {
  const user = res.locals.user;
  if (!user) throw new HttpError(401, "Authentication required");
  return user;
}
