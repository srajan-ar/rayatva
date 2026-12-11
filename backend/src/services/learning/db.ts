import { HttpError } from "../../errors/http-error.js";

function prismaCode(error: unknown): string | undefined {
  return typeof error === "object" && error !== null && "code" in error
    ? String((error as { code?: unknown }).code)
    : undefined;
}

/** Runs a database operation, mapping Prisma failures to visitor-safe HTTP errors. */
export async function runQuery<T>(
  operation: () => Promise<T>,
  messages: { conflict?: string; notFound?: string } = {}
): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof HttpError) throw error;
    const code = prismaCode(error);
    if (code === "P2002") throw new HttpError(409, messages.conflict ?? "Resource already exists");
    if (code === "P2025") throw new HttpError(404, messages.notFound ?? "Resource not found");
    throw new HttpError(503, "Service is temporarily unavailable");
  }
}
