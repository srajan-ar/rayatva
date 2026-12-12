import type { Options } from "pino-http";

/**
 * HTTP log settings. Credentials and personal data in headers are redacted:
 * bearer tokens (Supabase sessions), cookies and webhook signatures must
 * never reach logs.
 */
export const REDACTED_PATHS = [
  "req.headers.authorization",
  "req.headers.cookie",
  "req.headers['webhook-signature']",
  "req.headers['x-api-key']",
  "res.headers['set-cookie']"
];

export const httpLoggerOptions: Options = {
  genReqId: (req) => req.headers["x-request-id"]?.toString() || "unknown",
  redact: { paths: REDACTED_PATHS, censor: "[redacted]" }
};
