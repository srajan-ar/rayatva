import type { Request, Response } from "express";
import rateLimit, { type RateLimitRequestHandler } from "express-rate-limit";
import { env } from "../config/env.js";

function limiter(options: {
  windowMs: number;
  limit: number;
  code: string;
  message: string;
  perUser?: boolean;
}): RateLimitRequestHandler {
  return rateLimit({
    windowMs: options.windowMs,
    limit: options.limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    // Per-user limiters run after requireAuth so the key is the verified user,
    // which keeps students behind a shared IP (schools, mobile carriers) apart.
    ...(options.perUser
      ? {
          keyGenerator: (_req: Request, res: Response) =>
            `user:${res.locals.user?.id ?? "anonymous"}`
        }
      : {}),
    message: { success: false, message: options.message, code: options.code }
  });
}

const FIFTEEN_MINUTES = 15 * 60 * 1000;

/** Coarse per-IP ceiling in front of authenticated routes (before token verification). */
export const authenticatedIpLimiter = limiter({
  windowMs: FIFTEEN_MINUTES,
  limit: env.AUTHENTICATED_RATE_LIMIT_MAX,
  code: "RATE_LIMITED",
  message: "Too many requests. Please try again later."
});

/** Signed playback URLs per user. A lesson open or token refresh uses one. */
export const playbackLimiter = limiter({
  windowMs: FIFTEEN_MINUTES,
  limit: env.PLAYBACK_RATE_LIMIT_MAX,
  code: "PLAYBACK_RATE_LIMITED",
  message: "Too many playback requests. Please wait a moment and try again.",
  perUser: true
});

/** Progress reports per user (the player sends at most one every 30 s while playing). */
export const progressLimiter = limiter({
  windowMs: FIFTEEN_MINUTES,
  limit: env.PROGRESS_RATE_LIMIT_MAX,
  code: "PROGRESS_RATE_LIMITED",
  message: "Too many progress updates.",
  perUser: true
});

/** Upload sessions per administrator per hour; each creates a provider video. */
export const uploadLimiter = limiter({
  windowMs: 60 * 60 * 1000,
  limit: env.UPLOAD_RATE_LIMIT_MAX,
  code: "UPLOAD_RATE_LIMITED",
  message: "Too many upload sessions. Please try again later.",
  perUser: true
});

/** Webhook deliveries per IP per minute; signatures are still verified on every request. */
export const webhookLimiter = limiter({
  windowMs: 60 * 1000,
  limit: env.WEBHOOK_RATE_LIMIT_MAX,
  code: "RATE_LIMITED",
  message: "Too many requests."
});

/** Route groups with their own limiters are excluded from the general API limiter. */
export function hasDedicatedLimiter(req: Request): boolean {
  return /^\/v1\/(me|admin|webhooks)(\/|$)/.test(req.path);
}
