import express, { Router } from "express";
import { receiveStreamWebhook } from "../controllers/video-webhook.controller.js";
import { webhookLimiter } from "../middleware/rate-limit.middleware.js";

const router = Router();

// Signature verification needs the exact received bytes, so parse the body raw.
router.post(
  "/cloudflare-stream",
  webhookLimiter,
  express.raw({ type: () => true, limit: "256kb" }),
  receiveStreamWebhook
);

export default router;
