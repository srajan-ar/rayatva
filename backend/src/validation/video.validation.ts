import { z } from "zod";

/** Container formats Cloudflare Stream accepts. Advisory: Stream rejects non-video files itself. */
export const allowedVideoContentTypes = [
  "video/mp4",
  "video/quicktime",
  "video/x-matroska",
  "video/webm",
  "video/x-msvideo",
  "video/x-flv",
  "video/mpeg",
  "video/mp2t",
  "video/3gpp"
] as const;

/** Cloudflare Stream's documented maximum file size is 30 GB. */
export const MAX_VIDEO_UPLOAD_BYTES = 30 * 1024 * 1024 * 1024;

export const createVideoUploadSchema = z
  .object({
    method: z.enum(["BASIC", "TUS"]).default("TUS"),
    uploadLengthBytes: z.number().int().min(1).max(MAX_VIDEO_UPLOAD_BYTES),
    contentType: z.enum(allowedVideoContentTypes),
    fileName: z
      .string()
      .trim()
      .min(1)
      .max(200)
      .refine(
        (name) => !/[\\/]/.test(name) && ![...name].some((char) => char.charCodeAt(0) < 32),
        "Invalid file name"
      )
      .optional()
  })
  .strict();

export type CreateVideoUploadInput = z.infer<typeof createVideoUploadSchema>;
