import "dotenv/config";
import { z } from "zod";

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
    PORT: z.coerce.number().int().min(1).max(65535).default(5000),
    FRONTEND_URL: z
      .string()
      .trim()
      .default("http://localhost:3000")
      .transform((value) =>
        value
          .split(",")
          .map((origin) => origin.trim())
          .filter(Boolean)
      )
      .pipe(z.array(z.string().url()).min(1)),
    DATABASE_URL: z
      .preprocess(
        (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
        z.string().trim().optional()
      )
      .refine(
        (value) => value === undefined || /^postgres(?:ql)?:\/\//i.test(value),
        "DATABASE_URL must be a PostgreSQL connection string"
      ),
    DIRECT_URL: z
      .preprocess(
        (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
        z.string().trim().optional()
      )
      .refine(
        (value) => value === undefined || /^postgres(?:ql)?:\/\//i.test(value),
        "DIRECT_URL must be a PostgreSQL connection string"
      ),
    TRUST_PROXY: z
      .preprocess(
        (value) => {
          if (typeof value !== "string") return value;
          const trimmed = value.trim().toLowerCase();
          if (trimmed === "") return undefined;
          if (trimmed === "false") return false;
          if (/^\d+$/.test(trimmed)) return Number(trimmed);
          return trimmed;
        },
        z.union([z.boolean(), z.number().int().min(0).max(10), z.string().min(1)])
      )
      .default(false),
    API_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1_000).max(86_400_000).default(900_000),
    API_RATE_LIMIT_MAX: z.coerce.number().int().min(1).max(10_000).default(100),
    ENQUIRY_RATE_LIMIT_WINDOW_MS: z.coerce
      .number()
      .int()
      .min(1_000)
      .max(86_400_000)
      .default(900_000),
    ENQUIRY_RATE_LIMIT_MAX: z.coerce.number().int().min(1).max(500).default(10)
  })
  .superRefine((value, context) => {
    if (value.NODE_ENV === "production" && !value.DATABASE_URL) {
      context.addIssue({
        code: "custom",
        path: ["DATABASE_URL"],
        message: "DATABASE_URL is required in production"
      });
    }
    if (value.NODE_ENV === "production" && !value.DIRECT_URL) {
      context.addIssue({
        code: "custom",
        path: ["DIRECT_URL"],
        message: "DIRECT_URL is required in production migrations"
      });
    }
  });

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  throw new Error(
    `Invalid environment configuration: ${JSON.stringify(parsedEnv.error.flatten().fieldErrors)}`
  );
}

export const env = parsedEnv.data;
