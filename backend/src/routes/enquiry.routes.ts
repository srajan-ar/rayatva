import { Router } from "express";
import rateLimit from "express-rate-limit";
import { env } from "../config/env.js";
import { submitEnquiry } from "../controllers/enquiry.controller.js";

const router = Router();

const enquiryLimiter = rateLimit({
  windowMs: env.ENQUIRY_RATE_LIMIT_WINDOW_MS,
  limit: env.ENQUIRY_RATE_LIMIT_MAX,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many enquiries. Please try again later.",
    code: "ENQUIRY_RATE_LIMITED"
  }
});

router.post("/", enquiryLimiter, submitEnquiry);

export default router;
