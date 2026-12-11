import { z } from "zod";
import type { ZodType } from "zod";
import { HttpError } from "../errors/http-error.js";

/** Database ids are cuids: short, lowercase alphanumeric. */
export const idSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9]+$/i, "Invalid id");

/** Parses input or throws a 400 HttpError listing field issues. */
export function parseOrThrow<T>(schema: ZodType<T>, input: unknown, message: string): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    throw new HttpError(400, message, {
      issues: parsed.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message
      }))
    });
  }
  return parsed.data;
}
