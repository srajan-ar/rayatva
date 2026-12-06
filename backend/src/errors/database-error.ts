import { HttpError } from "./http-error.js";

export function classifyDatabaseError(error: unknown): HttpError {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String((error as { code?: unknown }).code)
      : undefined;

  if (code === "P2002") {
    return new HttpError(409, "The enquiry was already submitted");
  }

  if (
    code === "P1001" ||
    code === "P1008" ||
    code === "P1017" ||
    code === "P2024"
  ) {
    return new HttpError(503, "Enquiry service is temporarily unavailable");
  }

  return new HttpError(503, "Enquiry service is temporarily unavailable");
}
