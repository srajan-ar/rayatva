import { HttpError } from "./http-error.js";
import { VideoProviderError } from "../services/video/video.types.js";

/** Converts provider failures into visitor-safe HTTP errors. */
export function toVideoHttpError(error: unknown): HttpError {
  if (error instanceof HttpError) return error;

  if (error instanceof VideoProviderError) {
    if (error.code === "NOT_CONFIGURED") {
      return new HttpError(503, "Video service is not configured");
    }
    if (
      error.code === "RATE_LIMITED" ||
      error.code === "TIMEOUT" ||
      error.code === "NETWORK_ERROR"
    ) {
      return new HttpError(503, "Video service is temporarily unavailable");
    }
    return new HttpError(502, "Video service request failed");
  }

  return new HttpError(503, "Service is temporarily unavailable");
}
