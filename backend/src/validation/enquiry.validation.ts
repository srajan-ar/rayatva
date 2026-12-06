import { z } from "zod";

export const enquiryServiceValues = [
  "DIGITAL_MARKETING",
  "WEB_DEVELOPMENT",
  "SOCIAL_MEDIA",
  "INFLUENCER_MARKETING",
  "BRAND_MARKETING",
  "BUSINESS_WEBSITE"
] as const;

export const createEnquirySchema = z.object({
  service: z.enum(enquiryServiceValues),
  name: z
    .string()
    .trim()
    .min(1, "Name is required")
    .max(100, "Name must be 100 characters or fewer"),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("A valid email address is required")
    .max(254, "Email must be 254 characters or fewer"),
  phone: z
    .string()
    .trim()
    .max(32, "Phone must be 32 characters or fewer")
    .optional()
    .or(z.literal("")),
  message: z
    .string()
    .trim()
    .min(1, "Message is required")
    .max(5000, "Message must be 5000 characters or fewer"),
  website: z.string().trim().max(0, "Invalid submission").optional()
});

export type CreateEnquiryInput = z.infer<typeof createEnquirySchema>;
