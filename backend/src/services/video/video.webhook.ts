import { createHmac, timingSafeEqual } from "node:crypto";
import { HttpError } from "../../errors/http-error.js";
import { toVideoHttpError } from "../../errors/video-error.js";
import { cloudflareVideoSchema, mapCloudflareVideo } from "./cloudflare-stream.provider.js";
import { requireVideoProvider } from "./video.provider.js";
import { confirmAndApplyProviderStatus } from "./video.service.js";

/**
 * Verifies a Cloudflare Stream `Webhook-Signature` header
 * (`time=<unix seconds>,sig1=<hex HMAC-SHA256>`). The signed string is
 * `<time>.<raw request body>`, so the body must be the exact received bytes.
 */
export function verifyStreamWebhookSignature(
  rawBody: Buffer,
  header: string | undefined,
  secret: string,
  toleranceSeconds: number,
  nowSeconds = Math.floor(Date.now() / 1000)
): boolean {
  if (!header || !secret) return false;

  const parts = new Map<string, string>();
  for (const part of header.split(",")) {
    const index = part.indexOf("=");
    if (index > 0) parts.set(part.slice(0, index).trim(), part.slice(index + 1).trim());
  }

  const time = parts.get("time");
  const signature = parts.get("sig1");
  if (!time || !/^\d{1,12}$/.test(time) || !signature || !/^[a-f0-9]{64}$/i.test(signature)) {
    return false;
  }
  if (Math.abs(nowSeconds - Number(time)) > toleranceSeconds) return false;

  const expected = createHmac("sha256", secret).update(`${time}.`).update(rawBody).digest();
  return timingSafeEqual(expected, Buffer.from(signature, "hex"));
}

export interface StreamWebhookOutcome {
  matched: boolean;
  status: string | null;
  changed: boolean;
}

/**
 * Processes a verified webhook body. A "ready" notification is confirmed
 * against the provider API before the video is marked playable.
 */
export async function handleStreamWebhook(rawBody: Buffer): Promise<StreamWebhookOutcome> {
  let body: unknown;
  try {
    body = JSON.parse(rawBody.toString("utf8"));
  } catch {
    throw new HttpError(400, "Invalid webhook payload");
  }

  const parsed = cloudflareVideoSchema.safeParse(body);
  if (!parsed.success) throw new HttpError(400, "Invalid webhook payload");

  let details = mapCloudflareVideo(parsed.data);

  if (details.state === "ready") {
    try {
      const confirmed = await requireVideoProvider().getVideo(details.providerVideoId);
      if (!confirmed) return { matched: false, status: null, changed: false };
      details = confirmed;
    } catch (error) {
      throw toVideoHttpError(error);
    }
  }

  return confirmAndApplyProviderStatus(details);
}
