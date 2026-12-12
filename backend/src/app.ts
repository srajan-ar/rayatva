import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { pinoHttp } from "pino-http";

import { env } from "./config/env.js";
import healthRoutes from "./routes/health.routes.js";
import enquiryRoutes from "./routes/enquiry.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import meRoutes from "./routes/me.routes.js";
import courseRoutes from "./routes/course.routes.js";
import webhookRoutes from "./routes/webhook.routes.js";
import { notFoundHandler } from "./middleware/not-found.middleware.js";
import { errorHandler } from "./middleware/error.middleware.js";
import { HttpError } from "./errors/http-error.js";
import { requestIdMiddleware } from "./middleware/request-id.middleware.js";
import { hasDedicatedLimiter } from "./middleware/rate-limit.middleware.js";

const app = express();

app.disable("x-powered-by");
app.set("trust proxy", env.TRUST_PROXY);

app.use(helmet());
app.use(requestIdMiddleware);

if (env.NODE_ENV !== "test") {
  app.use(
    pinoHttp({
      genReqId: (req) => req.headers["x-request-id"]?.toString() || "unknown"
    })
  );
}

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || env.FRONTEND_URL.includes(origin)) {
        callback(null, true);
        return;
      }

      callback(new HttpError(403, "Origin is not allowed by CORS"));
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Request-ID"],
    exposedHeaders: ["X-Request-ID"]
  })
);

// Webhooks are mounted before the JSON parser: they verify signatures over the raw body.
app.use("/api/v1/webhooks", webhookRoutes);

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));

const apiLimiter = rateLimit({
  windowMs: env.API_RATE_LIMIT_WINDOW_MS,
  limit: env.API_RATE_LIMIT_MAX,
  standardHeaders: "draft-8" as const,
  legacyHeaders: false,
  skip: hasDedicatedLimiter,
  message: {
    success: false,
    message: "Too many requests. Please try again later."
  }
});

app.use("/api", apiLimiter);
app.use("/api/v1/health", healthRoutes);
app.use("/api/v1/enquiries", enquiryRoutes);
app.use("/api/v1/courses", courseRoutes);
app.use("/api/v1/admin", adminRoutes);
app.use("/api/v1/me", meRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
