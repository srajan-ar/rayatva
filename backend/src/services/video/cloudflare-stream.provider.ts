import { createPrivateKey, sign, type KeyObject } from "node:crypto";
import { z } from "zod";
import {
  VideoProviderError,
  type CreateDirectUploadInput,
  type CreatedDirectUpload,
  type PlaybackAuthorization,
  type ProviderVideoDetails,
  type ProviderVideoState,
  type VideoProviderClient
} from "./video.types.js";

export interface CloudflareStreamConfig {
  accountId: string;
  apiToken: string;
  customerCode: string;
  /** Signing key id and key (base64-encoded PEM as returned by Cloudflare, or raw PEM). */
  signingKeyId?: string;
  signingKey?: string;
  /** Hostnames allowed to embed playback, e.g. ["rayatva.com", "*.rayatva.com"]. */
  allowedOrigins: string[];
  timeoutMs: number;
  apiBaseUrl?: string;
  fetchImpl?: typeof fetch;
}

const CLOUDFLARE_API_BASE_URL = "https://api.cloudflare.com/client/v4";
/** Cloudflare Stream video uids are 32 hex characters. */
const VIDEO_UID_PATTERN = /^[a-f0-9]{32}$/i;

export function isCloudflareVideoUid(value: string): boolean {
  return VIDEO_UID_PATTERN.test(value);
}

const envelopeSchema = z.object({
  success: z.boolean(),
  errors: z.array(z.object({ code: z.number(), message: z.string() }).passthrough()).optional(),
  result: z.unknown()
});

export const cloudflareVideoSchema = z
  .object({
    uid: z.string().regex(VIDEO_UID_PATTERN),
    readyToStream: z.boolean().optional(),
    status: z
      .object({
        state: z.string().optional(),
        errorReasonCode: z.string().nullable().optional(),
        // The webhook docs show both spellings; accept either.
        errReasonCode: z.string().nullable().optional()
      })
      .passthrough()
      .nullable()
      .optional(),
    duration: z.number().nullable().optional(),
    thumbnail: z.string().nullable().optional(),
    requireSignedURLs: z.boolean().nullable().optional(),
    allowedOrigins: z.array(z.string()).nullable().optional()
  })
  .passthrough();

export type CloudflareVideo = z.infer<typeof cloudflareVideoSchema>;

const directUploadResultSchema = z
  .object({
    uploadURL: z.string().url(),
    uid: z.string().regex(VIDEO_UID_PATTERN)
  })
  .passthrough();

/** Maps a Cloudflare video object to the provider-neutral representation. */
export function mapCloudflareVideo(
  video: CloudflareVideo,
  requiredOrigins: string[] = []
): ProviderVideoDetails {
  const rawState = video.status?.state ?? null;
  const readyToStream = video.readyToStream === true;

  let state: ProviderVideoState;
  switch (rawState) {
    case "pendingupload":
      state = "pending_upload";
      break;
    case "downloading":
    case "queued":
    case "inprogress":
      state = "processing";
      break;
    case "ready":
      // Only treat as ready when Cloudflare also reports it can be streamed.
      state = readyToStream ? "ready" : "processing";
      break;
    case "error":
      state = "error";
      break;
    default:
      state = "unknown";
  }

  const duration = typeof video.duration === "number" && video.duration > 0 ? video.duration : null;

  return {
    providerVideoId: video.uid,
    state,
    rawState,
    readyToStream,
    durationSeconds: duration === null ? null : Math.round(duration),
    thumbnailUrl: video.thumbnail || null,
    requireSignedUrls: video.requireSignedURLs === true,
    allowedOrigins: video.allowedOrigins ?? [],
    playbackProtected:
      video.requireSignedURLs === true &&
      requiredOrigins.every((origin) => (video.allowedOrigins ?? []).includes(origin)),
    errorCode: video.status?.errorReasonCode || video.status?.errReasonCode || null
  };
}

function base64Url(input: Buffer | string): string {
  return Buffer.from(input).toString("base64url");
}

function encodeTusMetadataValue(value: string): string {
  return Buffer.from(value, "utf8").toString("base64");
}

export function classifyHttpStatus(status: number): VideoProviderError {
  if (status === 401 || status === 403) {
    return new VideoProviderError("AUTHENTICATION_FAILED", false, status);
  }
  if (status === 404) return new VideoProviderError("NOT_FOUND", false, status);
  if (status === 429) return new VideoProviderError("RATE_LIMITED", true, status);
  if (status === 408) return new VideoProviderError("TIMEOUT", true, status);
  if (status >= 500) return new VideoProviderError("PROVIDER_ERROR", true, status);
  return new VideoProviderError("BAD_REQUEST", false, status);
}

export class CloudflareStreamProvider implements VideoProviderClient {
  private signingKeyObject: KeyObject | null = null;
  private readonly fetchImpl: typeof fetch;
  private readonly apiBaseUrl: string;

  constructor(private readonly config: CloudflareStreamConfig) {
    if (!config.accountId || !config.apiToken || !config.customerCode) {
      throw new VideoProviderError("NOT_CONFIGURED", false);
    }
    this.fetchImpl = config.fetchImpl ?? fetch;
    this.apiBaseUrl = config.apiBaseUrl ?? CLOUDFLARE_API_BASE_URL;
  }

  private streamUrl(path = ""): string {
    return `${this.apiBaseUrl}/accounts/${encodeURIComponent(this.config.accountId)}/stream${path}`;
  }

  private assertVideoUid(providerVideoId: string): void {
    if (!isCloudflareVideoUid(providerVideoId)) {
      throw new VideoProviderError("BAD_REQUEST", false);
    }
  }

  private async send(url: string, init: RequestInit): Promise<Response> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.config.timeoutMs);

    try {
      return await this.fetchImpl(url, {
        ...init,
        headers: {
          Authorization: `Bearer ${this.config.apiToken}`,
          ...(init.headers as Record<string, string> | undefined)
        },
        signal: controller.signal
      });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        throw new VideoProviderError("TIMEOUT", true);
      }
      throw new VideoProviderError("NETWORK_ERROR", true);
    } finally {
      clearTimeout(timeout);
    }
  }

  private async readResult(response: Response): Promise<unknown> {
    if (!response.ok) {
      throw classifyHttpStatus(response.status);
    }

    const body: unknown = await response.json().catch(() => null);
    const envelope = envelopeSchema.safeParse(body);
    if (!envelope.success) {
      throw new VideoProviderError("INVALID_RESPONSE", true, response.status);
    }
    if (!envelope.data.success) {
      throw new VideoProviderError("PROVIDER_ERROR", false, response.status);
    }
    return envelope.data.result;
  }

  async createDirectUpload(input: CreateDirectUploadInput): Promise<CreatedDirectUpload> {
    if (input.maxDurationSeconds < 1 || input.maxDurationSeconds > 36_000) {
      throw new VideoProviderError("BAD_REQUEST", false);
    }
    if (input.creator && input.creator.length > 64) {
      throw new VideoProviderError("BAD_REQUEST", false);
    }

    return input.method === "TUS" ? this.createTusUpload(input) : this.createBasicUpload(input);
  }

  private async createBasicUpload(input: CreateDirectUploadInput): Promise<CreatedDirectUpload> {
    const response = await this.send(this.streamUrl("/direct_upload"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        maxDurationSeconds: input.maxDurationSeconds,
        expiry: input.expiresAt.toISOString(),
        requireSignedURLs: true,
        allowedOrigins: this.config.allowedOrigins,
        meta: input.metadata,
        ...(input.creator ? { creator: input.creator } : {})
      })
    });

    const parsed = directUploadResultSchema.safeParse(await this.readResult(response));
    if (!parsed.success) {
      throw new VideoProviderError("INVALID_RESPONSE", true);
    }

    return {
      method: "BASIC",
      providerVideoId: parsed.data.uid,
      uploadUrl: parsed.data.uploadURL,
      expiresAt: input.expiresAt
    };
  }

  private async createTusUpload(input: CreateDirectUploadInput): Promise<CreatedDirectUpload> {
    if (!input.uploadLengthBytes || input.uploadLengthBytes < 1) {
      throw new VideoProviderError("BAD_REQUEST", false);
    }

    const metadata = [
      // Key casing follows Cloudflare's direct creator upload example.
      `maxDurationSeconds ${encodeTusMetadataValue(String(input.maxDurationSeconds))}`,
      `expiry ${encodeTusMetadataValue(input.expiresAt.toISOString().replace(/\.\d{3}Z$/, "Z"))}`,
      "requiresignedurls",
      // allowedorigins is omitted: its tus wire format is undocumented. Origins and
      // signed URLs are enforced through the edit API before the video is marked READY.
      ...(input.metadata["name"] ? [`name ${encodeTusMetadataValue(input.metadata["name"])}`] : [])
    ].join(",");

    const response = await this.send(this.streamUrl("?direct_user=true"), {
      method: "POST",
      headers: {
        "Tus-Resumable": "1.0.0",
        "Upload-Length": String(input.uploadLengthBytes),
        "Upload-Metadata": metadata,
        ...(input.creator ? { "Upload-Creator": input.creator } : {})
      }
    });

    if (!response.ok) {
      throw classifyHttpStatus(response.status);
    }

    const uploadUrl = response.headers.get("location");
    const providerVideoId = response.headers.get("stream-media-id");

    if (!uploadUrl || !providerVideoId || !isCloudflareVideoUid(providerVideoId)) {
      throw new VideoProviderError("INVALID_RESPONSE", true, response.status);
    }
    try {
      if (new URL(uploadUrl).protocol !== "https:") throw new Error("insecure");
    } catch {
      throw new VideoProviderError("INVALID_RESPONSE", true, response.status);
    }

    return { method: "TUS", providerVideoId, uploadUrl, expiresAt: input.expiresAt };
  }

  async getVideo(providerVideoId: string): Promise<ProviderVideoDetails | null> {
    this.assertVideoUid(providerVideoId);
    const response = await this.send(this.streamUrl(`/${providerVideoId}`), { method: "GET" });

    if (response.status === 404) return null;

    const parsed = cloudflareVideoSchema.safeParse(await this.readResult(response));
    if (!parsed.success) {
      throw new VideoProviderError("INVALID_RESPONSE", true);
    }
    return mapCloudflareVideo(parsed.data, this.config.allowedOrigins);
  }

  async requireSignedPlayback(providerVideoId: string): Promise<void> {
    this.assertVideoUid(providerVideoId);
    const response = await this.send(this.streamUrl(`/${providerVideoId}`), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        uid: providerVideoId,
        requireSignedURLs: true,
        allowedOrigins: this.config.allowedOrigins
      })
    });

    const parsed = cloudflareVideoSchema.safeParse(await this.readResult(response));
    if (!parsed.success || parsed.data.requireSignedURLs !== true) {
      throw new VideoProviderError("INVALID_RESPONSE", true);
    }
  }

  async deleteVideo(providerVideoId: string): Promise<void> {
    this.assertVideoUid(providerVideoId);
    const response = await this.send(this.streamUrl(`/${providerVideoId}`), { method: "DELETE" });

    if (response.ok || response.status === 404) return;
    throw classifyHttpStatus(response.status);
  }

  private getSigningKey(): KeyObject {
    if (this.signingKeyObject) return this.signingKeyObject;

    const { signingKey, signingKeyId } = this.config;
    if (!signingKey || !signingKeyId) {
      throw new VideoProviderError("NOT_CONFIGURED", false);
    }

    try {
      const pem = signingKey.includes("-----BEGIN")
        ? signingKey
        : Buffer.from(signingKey, "base64").toString("utf8");
      this.signingKeyObject = createPrivateKey(pem);
    } catch {
      throw new VideoProviderError("NOT_CONFIGURED", false);
    }
    return this.signingKeyObject;
  }

  createPlaybackAuthorization(providerVideoId: string, ttlSeconds: number): PlaybackAuthorization {
    this.assertVideoUid(providerVideoId);
    if (ttlSeconds < 1 || ttlSeconds > 86_400) {
      // Cloudflare rejects tokens that expire more than 24 hours after signing.
      throw new VideoProviderError("BAD_REQUEST", false);
    }

    const key = this.getSigningKey();
    const keyId = this.config.signingKeyId as string;
    const now = Math.floor(Date.now() / 1000);
    const exp = now + ttlSeconds;

    const header = base64Url(JSON.stringify({ alg: "RS256", kid: keyId, typ: "JWT" }));
    const payload = base64Url(
      JSON.stringify({ sub: providerVideoId, kid: keyId, nbf: now - 30, exp })
    );
    const signature = sign("RSA-SHA256", Buffer.from(`${header}.${payload}`), key).toString(
      "base64url"
    );
    const token = `${header}.${payload}.${signature}`;
    const base = `https://customer-${this.config.customerCode}.cloudflarestream.com/${token}`;

    return {
      token,
      expiresAt: new Date(exp * 1000),
      hlsUrl: `${base}/manifest/video.m3u8`,
      dashUrl: `${base}/manifest/video.mpd`,
      iframeUrl: `${base}/iframe`,
      thumbnailUrl: `${base}/thumbnails/thumbnail.jpg`
    };
  }
}
