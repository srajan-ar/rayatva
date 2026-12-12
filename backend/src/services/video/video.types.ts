/**
 * Provider-neutral video types. Cloudflare-specific details stay inside the
 * Cloudflare adapter so the rest of the application never depends on them.
 */

export type VideoUploadMethod = "BASIC" | "TUS";

/** Normalised processing state reported by a provider. */
export type ProviderVideoState = "pending_upload" | "processing" | "ready" | "error" | "unknown";

export interface CreateDirectUploadInput {
  method: VideoUploadMethod;
  maxDurationSeconds: number;
  expiresAt: Date;
  /** Required for tus uploads: total file size in bytes. */
  uploadLengthBytes?: number;
  /** Non-sensitive labels stored with the provider video (e.g. lesson id). */
  metadata: Record<string, string>;
  /** Internal id of the uploading user (max 64 chars). */
  creator?: string;
}

export interface CreatedDirectUpload {
  method: VideoUploadMethod;
  providerVideoId: string;
  /** One-time, short-lived URL. Never persist it. */
  uploadUrl: string;
  expiresAt: Date;
}

export interface ProviderVideoDetails {
  providerVideoId: string;
  state: ProviderVideoState;
  rawState: string | null;
  readyToStream: boolean;
  durationSeconds: number | null;
  thumbnailUrl: string | null;
  requireSignedUrls: boolean;
  allowedOrigins: string[];
  /** Signed URLs required and every configured playback origin applied. */
  playbackProtected: boolean;
  errorCode: string | null;
}

export interface PlaybackAuthorization {
  /** Short-lived signed token. Never persist it. */
  token: string;
  expiresAt: Date;
  hlsUrl: string;
  dashUrl: string;
  iframeUrl: string;
  thumbnailUrl: string;
}

export interface VideoProviderClient {
  createDirectUpload(input: CreateDirectUploadInput): Promise<CreatedDirectUpload>;
  /** Returns null when the provider does not know the video. */
  getVideo(providerVideoId: string): Promise<ProviderVideoDetails | null>;
  /** Ensures the video can only be played with a signed token and from allowed origins. */
  requireSignedPlayback(providerVideoId: string): Promise<void>;
  /** Treats an already-deleted video as success. */
  deleteVideo(providerVideoId: string): Promise<void>;
  createPlaybackAuthorization(providerVideoId: string, ttlSeconds: number): PlaybackAuthorization;
}

export type VideoProviderErrorCode =
  | "NOT_CONFIGURED"
  | "AUTHENTICATION_FAILED"
  | "BAD_REQUEST"
  | "NOT_FOUND"
  | "RATE_LIMITED"
  | "TIMEOUT"
  | "NETWORK_ERROR"
  | "INVALID_RESPONSE"
  | "PROVIDER_ERROR";

/** Sanitised provider failure: never carries credentials or raw provider bodies. */
export class VideoProviderError extends Error {
  constructor(
    public readonly code: VideoProviderErrorCode,
    public readonly retryable: boolean,
    public readonly httpStatus?: number
  ) {
    super(`Video provider error: ${code}`);
    this.name = "VideoProviderError";
  }
}
