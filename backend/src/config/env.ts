import "dotenv/config";
import { z } from "zod";
import { isSupabaseHost } from "../database/ssl.js";

const optionalString = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.string().trim().optional()
);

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
    DATABASE_URL: z.preprocess(
      (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
      z
        .string()
        .trim()
        .optional()
        .refine((value) => {
          if (value === undefined) return true;
          try {
            const url = new URL(value);
            return url.protocol === "postgres:" || url.protocol === "postgresql:";
          } catch {
            return false;
          }
        }, "DATABASE_URL must be a valid PostgreSQL URL")
    ),
    DIRECT_URL: z.preprocess(
      (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
      z
        .string()
        .trim()
        .optional()
        .refine((value) => {
          if (value === undefined) return true;
          try {
            const url = new URL(value);
            return url.protocol === "postgres:" || url.protocol === "postgresql:";
          } catch {
            return false;
          }
        }, "DIRECT_URL must be a valid PostgreSQL URL")
    ),
    /** CA for verifying the database server certificate (Supabase uses a private root CA). */
    DATABASE_SSL_CA_FILE: optionalString,
    DATABASE_SSL_CA: optionalString,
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
    ENQUIRY_RATE_LIMIT_MAX: z.coerce.number().int().min(1).max(500).default(10),
    AUTHENTICATED_RATE_LIMIT_MAX: z.coerce.number().int().min(1).max(100_000).default(1_000),
    PLAYBACK_RATE_LIMIT_MAX: z.coerce.number().int().min(1).max(10_000).default(60),
    PROGRESS_RATE_LIMIT_MAX: z.coerce.number().int().min(1).max(10_000).default(200),
    UPLOAD_RATE_LIMIT_MAX: z.coerce.number().int().min(1).max(1_000).default(30),
    WEBHOOK_RATE_LIMIT_MAX: z.coerce.number().int().min(1).max(100_000).default(600),
    EMAIL_NOTIFICATIONS_ENABLED: z
      .enum(["true", "false"])
      .transform((value) => value === "true")
      .default(false),
    EMAIL_PROVIDER: z.enum(["resend"]).default("resend"),
    RESEND_API_KEY: z.string().trim().optional(),
    EMAIL_FROM: z.string().trim().email().optional(),
    EMAIL_TO: z.preprocess(
      (value) =>
        typeof value === "string"
          ? value
              .split(",")
              .map((recipient) => recipient.trim())
              .filter(Boolean)
          : value,
      z.array(z.string().email()).min(1).optional()
    ),
    EMAIL_TIMEOUT_MS: z.coerce.number().int().min(1_000).max(60_000).default(10_000),

    // Authentication: Supabase Auth access tokens verified via the project's JWKS.
    AUTH_PROVIDER: z.enum(["none", "supabase"]).default("none"),
    SUPABASE_URL: optionalString.pipe(z.string().url().optional()),
    SUPABASE_JWT_AUDIENCE: z.string().trim().min(1).default("authenticated"),

    // Cloudflare Stream
    CLOUDFLARE_STREAM_ENABLED: z
      .enum(["true", "false"])
      .transform((value) => value === "true")
      .default(false),
    CLOUDFLARE_ACCOUNT_ID: optionalString,
    CLOUDFLARE_STREAM_API_TOKEN: optionalString,
    CLOUDFLARE_STREAM_CUSTOMER_CODE: optionalString.pipe(
      z
        .string()
        .regex(/^[a-z0-9]+$/i, "must be the code from customer-<CODE>.cloudflarestream.com")
        .optional()
    ),
    CLOUDFLARE_STREAM_SIGNING_KEY_ID: optionalString,
    CLOUDFLARE_STREAM_SIGNING_KEY: optionalString,
    CLOUDFLARE_STREAM_WEBHOOK_SECRET: optionalString,
    CLOUDFLARE_STREAM_ALLOWED_ORIGINS: z.preprocess(
      (value) =>
        typeof value === "string"
          ? value
              .split(",")
              .map((origin) => origin.trim())
              .filter(Boolean)
          : value,
      z
        .array(z.string().regex(/^(\*\.)?[a-z0-9.-]+(:\d+)?$/i, "must be hostnames without scheme"))
        .default([])
    ),
    CLOUDFLARE_STREAM_MAX_DURATION_SECONDS: z.coerce
      .number()
      .int()
      .min(1)
      .max(36_000)
      .default(10_800),
    CLOUDFLARE_STREAM_UPLOAD_EXPIRY_SECONDS: z.coerce
      .number()
      .int()
      .min(120)
      .max(21_600)
      .default(1_800),
    CLOUDFLARE_STREAM_PLAYBACK_TOKEN_TTL_SECONDS: z.coerce
      .number()
      .int()
      .min(60)
      .max(86_400)
      .default(7_200),
    CLOUDFLARE_STREAM_WEBHOOK_TOLERANCE_SECONDS: z.coerce
      .number()
      .int()
      .min(30)
      .max(3_600)
      .default(300),
    CLOUDFLARE_STREAM_TIMEOUT_MS: z.coerce.number().int().min(1_000).max(60_000).default(10_000)
  })
  .superRefine((value, context) => {
    if (value.AUTH_PROVIDER === "supabase" && !value.SUPABASE_URL) {
      context.addIssue({
        code: "custom",
        path: ["SUPABASE_URL"],
        message: "SUPABASE_URL is required when AUTH_PROVIDER is supabase"
      });
    }
    if (value.NODE_ENV === "production" && value.CLOUDFLARE_STREAM_ENABLED) {
      const required = [
        "CLOUDFLARE_ACCOUNT_ID",
        "CLOUDFLARE_STREAM_API_TOKEN",
        "CLOUDFLARE_STREAM_CUSTOMER_CODE",
        "CLOUDFLARE_STREAM_SIGNING_KEY_ID",
        "CLOUDFLARE_STREAM_SIGNING_KEY",
        "CLOUDFLARE_STREAM_WEBHOOK_SECRET"
      ] as const;
      for (const key of required) {
        if (!value[key]) {
          context.addIssue({
            code: "custom",
            path: [key],
            message: `${key} is required when Cloudflare Stream is enabled`
          });
        }
      }
      if (value.CLOUDFLARE_STREAM_ALLOWED_ORIGINS.length === 0) {
        context.addIssue({
          code: "custom",
          path: ["CLOUDFLARE_STREAM_ALLOWED_ORIGINS"],
          message: "CLOUDFLARE_STREAM_ALLOWED_ORIGINS is required in production"
        });
      }
    }
    if (
      value.NODE_ENV === "production" &&
      isSupabaseHost(value.DATABASE_URL) &&
      !value.DATABASE_SSL_CA_FILE &&
      !value.DATABASE_SSL_CA
    ) {
      context.addIssue({
        code: "custom",
        path: ["DATABASE_SSL_CA_FILE"],
        message: "DATABASE_SSL_CA_FILE or DATABASE_SSL_CA is required for Supabase in production"
      });
    }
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
    if (
      value.NODE_ENV === "production" &&
      value.FRONTEND_URL.some((origin) => /localhost|127\.0\.0\.1|0\.0\.0\.0/i.test(origin))
    ) {
      context.addIssue({
        code: "custom",
        path: ["FRONTEND_URL"],
        message: "FRONTEND_URL must not contain development hosts in production"
      });
    }
    if (value.NODE_ENV === "production" && value.TRUST_PROXY === false) {
      context.addIssue({
        code: "custom",
        path: ["TRUST_PROXY"],
        message: "TRUST_PROXY must be configured explicitly in production"
      });
    }
    if (
      value.NODE_ENV === "production" &&
      value.EMAIL_NOTIFICATIONS_ENABLED &&
      (!value.RESEND_API_KEY || !value.EMAIL_FROM || !value.EMAIL_TO?.length)
    ) {
      if (!value.RESEND_API_KEY) {
        context.addIssue({
          code: "custom",
          path: ["RESEND_API_KEY"],
          message: "RESEND_API_KEY is required when email notifications are enabled"
        });
      }
      if (!value.EMAIL_FROM) {
        context.addIssue({
          code: "custom",
          path: ["EMAIL_FROM"],
          message: "EMAIL_FROM is required when email notifications are enabled"
        });
      }
      if (!value.EMAIL_TO?.length) {
        context.addIssue({
          code: "custom",
          path: ["EMAIL_TO"],
          message: "EMAIL_TO is required when email notifications are enabled"
        });
      }
    }
  });

export function parseEnvironment(input: NodeJS.ProcessEnv) {
  const parsedEnv = envSchema.safeParse(input);

  if (!parsedEnv.success) {
    throw new Error(
      `Invalid environment configuration: ${JSON.stringify(parsedEnv.error.flatten().fieldErrors)}`
    );
  }

  return parsedEnv.data;
}

export const env = parseEnvironment(process.env);
