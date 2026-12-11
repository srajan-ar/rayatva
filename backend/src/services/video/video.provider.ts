import { env } from "../../config/env.js";
import { CloudflareStreamProvider } from "./cloudflare-stream.provider.js";
import { VideoProviderError, type VideoProviderClient } from "./video.types.js";

let cachedProvider: VideoProviderClient | null = null;

/** Returns the configured video provider, or null when video is disabled or incomplete. */
export function getVideoProvider(): VideoProviderClient | null {
  if (!env.CLOUDFLARE_STREAM_ENABLED) return null;
  if (cachedProvider) return cachedProvider;

  const accountId = env.CLOUDFLARE_ACCOUNT_ID;
  const apiToken = env.CLOUDFLARE_STREAM_API_TOKEN;
  const customerCode = env.CLOUDFLARE_STREAM_CUSTOMER_CODE;
  if (!accountId || !apiToken || !customerCode) return null;

  cachedProvider = new CloudflareStreamProvider({
    accountId,
    apiToken,
    customerCode,
    signingKeyId: env.CLOUDFLARE_STREAM_SIGNING_KEY_ID,
    signingKey: env.CLOUDFLARE_STREAM_SIGNING_KEY,
    allowedOrigins: env.CLOUDFLARE_STREAM_ALLOWED_ORIGINS,
    timeoutMs: env.CLOUDFLARE_STREAM_TIMEOUT_MS
  });
  return cachedProvider;
}

/** Like getVideoProvider but throws a sanitised NOT_CONFIGURED error. */
export function requireVideoProvider(): VideoProviderClient {
  const provider = getVideoProvider();
  if (!provider) throw new VideoProviderError("NOT_CONFIGURED", false);
  return provider;
}
