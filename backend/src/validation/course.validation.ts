import { z } from "zod";

const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3)
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must be lowercase words separated by hyphens");

const httpsUrl = z
  .string()
  .trim()
  .max(2048)
  .url()
  .refine((value) => value.startsWith("https://"), "Must be an https URL");

const priceFields = {
  /** Minor currency units (e.g. paise). */
  priceAmount: z.number().int().min(0).max(100_000_000).nullable().optional(),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, "Currency must be an ISO 4217 code")
    .nullable()
    .optional()
};

function priceIsConsistent(value: { priceAmount?: number | null; currency?: string | null }) {
  if (value.priceAmount === undefined && value.currency === undefined) return true;
  return (value.priceAmount ?? null) === null
    ? (value.currency ?? null) === null
    : (value.currency ?? null) !== null;
}

const priceMessage = {
  message: "priceAmount and currency must be set (or cleared) together",
  path: ["currency"]
};

export const createCourseSchema = z
  .object({
    slug: slugSchema,
    title: z.string().trim().min(1).max(200),
    shortDescription: z.string().trim().max(500).nullable().optional(),
    description: z.string().trim().max(20_000).nullable().optional(),
    thumbnailUrl: httpsUrl.nullable().optional(),
    ...priceFields
  })
  .strict()
  .refine(priceIsConsistent, priceMessage);

export const updateCourseSchema = z
  .object({
    slug: slugSchema.optional(),
    title: z.string().trim().min(1).max(200).optional(),
    shortDescription: z.string().trim().max(500).nullable().optional(),
    description: z.string().trim().max(20_000).nullable().optional(),
    thumbnailUrl: httpsUrl.nullable().optional(),
    status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]).optional(),
    ...priceFields
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, "No changes supplied")
  .refine(priceIsConsistent, priceMessage);

export const createModuleSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    description: z.string().trim().max(5_000).nullable().optional(),
    position: z.number().int().min(0).max(10_000).optional()
  })
  .strict();

export const createLessonSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    description: z.string().trim().max(20_000).nullable().optional(),
    position: z.number().int().min(0).max(10_000).optional(),
    type: z.enum(["VIDEO", "RESOURCE"]).default("VIDEO")
  })
  .strict();

export const updateLessonSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    description: z.string().trim().max(20_000).nullable().optional(),
    position: z.number().int().min(0).max(10_000).optional(),
    status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]).optional()
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, "No changes supplied");

export const grantEnrollmentSchema = z
  .object({
    email: z.string().trim().toLowerCase().email().max(254),
    expiresAt: z.coerce.date().nullable().optional()
  })
  .strict();

export type CreateCourseInput = z.infer<typeof createCourseSchema>;
export type UpdateCourseInput = z.infer<typeof updateCourseSchema>;
export type CreateModuleInput = z.infer<typeof createModuleSchema>;
export type CreateLessonInput = z.infer<typeof createLessonSchema>;
export type UpdateLessonInput = z.infer<typeof updateLessonSchema>;
export type GrantEnrollmentInput = z.infer<typeof grantEnrollmentSchema>;
