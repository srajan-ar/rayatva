import type { ErrorRequestHandler } from "express";
import { env } from "../config/env.js";
import { HttpError } from "../errors/http-error.js";

export const errorHandler: ErrorRequestHandler = (
  error,
  req,
  res,
  _next
) => {
  const statusCode =
    error instanceof HttpError
      ? error.statusCode
      : typeof error.status === "number"
      ? error.status
      : 500;

  if (statusCode >= 500 && env.NODE_ENV !== "test") {
    req.log?.error({ err: error }, "Unhandled request error");
  }

  const message =
    statusCode >= 500 && env.NODE_ENV === "production"
      ? "Internal server error"
      : error.message || "Something went wrong";

  res.status(statusCode).json({
    success: false,
    message,
    ...(error instanceof HttpError && error.details
      ? { data: error.details }
      : {}),
    requestId: res.locals.requestId
  });
};
