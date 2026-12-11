import express, { Router } from "express";
import { receiveStreamWebhook } from "../controllers/video-webhook.controller.js";

const router = Router();

// Signature verification needs the exact received bytes, so parse the body raw.
router.post(
  "/cloudflare-stream",
  express.raw({ type: () => true, limit: "256kb" }),
  receiveStreamWebhook
);

export default router;
