import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env.js";
import { HttpError } from "../errors/http-error.js";
import {
  handleStreamWebhook,
  verifyStreamWebhookSignature
} from "../services/video/video.webhook.js";

export async function receiveStreamWebhook(req: Request, res: Response, next: NextFunction) {
  try {
    const secret = env.CLOUDFLARE_STREAM_WEBHOOK_SECRET;
    if (!env.CLOUDFLARE_STREAM_ENABLED || !secret) {
      throw new HttpError(503, "Video webhooks are not configured");
    }

    const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    const valid = verifyStreamWebhookSignature(
      rawBody,
      req.header("webhook-signature"),
      secret,
      env.CLOUDFLARE_STREAM_WEBHOOK_TOLERANCE_SECONDS
    );
    if (!valid) {
      req.log?.warn("Rejected Cloudflare Stream webhook with invalid signature");
      throw new HttpError(401, "Invalid webhook signature");
    }

    const outcome = await handleStreamWebhook(rawBody);
    req.log?.info(
      { videoMatched: outcome.matched, videoStatus: outcome.status, changed: outcome.changed },
      "Processed Cloudflare Stream webhook"
    );

    // Unknown videos are acknowledged so the provider does not keep retrying.
    res.status(200).json({ success: true });
  } catch (error) {
    next(error);
  }
}
