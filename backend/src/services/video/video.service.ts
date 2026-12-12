import { env } from "../../config/env.js";
import { requirePrismaClient } from "../../database/prisma.js";
import { HttpError } from "../../errors/http-error.js";
import { toVideoHttpError } from "../../errors/video-error.js";
import { requireVideoProvider } from "./video.provider.js";
import type { ProviderVideoDetails, ProviderVideoState, VideoUploadMethod } from "./video.types.js";

export type VideoAssetStatus = "PENDING_UPLOAD" | "PROCESSING" | "READY" | "FAILED" | "DELETED";

/** Cloudflare basic (single POST) uploads are limited to 200 MB. */
export const BASIC_UPLOAD_MAX_BYTES = 200 * 1024 * 1024;

export interface CreateLessonVideoUploadInput {
  lessonId: string;
  adminUserId: string;
  method: VideoUploadMethod;
  uploadLengthBytes: number;
  fileName?: string;
}

export interface LessonVideoUploadSession {
  videoAssetId: string;
  method: VideoUploadMethod;
  uploadUrl: string;
  expiresAt: Date;
  maxDurationSeconds: number;
}

/**
 * Decides the next stored status for a provider-reported state, or null when
 * nothing should change. READY is never downgraded by late or repeated
 * events and DELETED is terminal.
 */
export function nextVideoStatus(
  current: VideoAssetStatus,
  provider: ProviderVideoState
): VideoAssetStatus | null {
  if (current === "DELETED") return null;

  switch (provider) {
    case "ready":
      return current === "READY" ? null : "READY";
    case "processing":
      return current === "PENDING_UPLOAD" ? "PROCESSING" : null;
    case "error":
      return current === "PENDING_UPLOAD" || current === "PROCESSING" ? "FAILED" : null;
    default:
      return null;
  }
}

async function runDb<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    throw toVideoHttpError(error);
  }
}

export async function createLessonVideoUpload(
  input: CreateLessonVideoUploadInput
): Promise<LessonVideoUploadSession> {
  if (input.method === "BASIC" && input.uploadLengthBytes > BASIC_UPLOAD_MAX_BYTES) {
    throw new HttpError(400, "Files over 200 MB must use resumable (tus) upload");
  }

  const prisma = requirePrismaClient();
  const provider = (() => {
    try {
      return requireVideoProvider();
    } catch (error) {
      throw toVideoHttpError(error);
    }
  })();

  const lesson = await runDb(() =>
    prisma.lesson.findUnique({ where: { id: input.lessonId }, select: { id: true, type: true } })
  );
  if (!lesson) throw new HttpError(404, "Lesson not found");
  if (lesson.type !== "VIDEO") throw new HttpError(409, "Lesson does not accept video uploads");

  const maxDurationSeconds = env.CLOUDFLARE_STREAM_MAX_DURATION_SECONDS;
  const expiresAt = new Date(Date.now() + env.CLOUDFLARE_STREAM_UPLOAD_EXPIRY_SECONDS * 1000);

  let upload;
  try {
    upload = await provider.createDirectUpload({
      method: input.method,
      maxDurationSeconds,
      expiresAt,
      uploadLengthBytes: input.uploadLengthBytes,
      metadata: {
        lessonId: lesson.id,
        ...(input.fileName ? { name: input.fileName } : {})
      },
      creator: input.adminUserId
    });
  } catch (error) {
    throw toVideoHttpError(error);
  }

  try {
    const asset = await prisma.videoAsset.create({
      data: {
        lessonId: lesson.id,
        provider: "CLOUDFLARE_STREAM",
        providerVideoId: upload.providerVideoId,
        uploadMethod: upload.method,
        status: "PENDING_UPLOAD",
        uploadExpiresAt: upload.expiresAt,
        createdById: input.adminUserId
      },
      select: { id: true }
    });

    return {
      videoAssetId: asset.id,
      method: upload.method,
      uploadUrl: upload.uploadUrl,
      expiresAt: upload.expiresAt,
      maxDurationSeconds
    };
  } catch (error) {
    // Do not leave an orphaned provider video that nothing references.
    await provider.deleteVideo(upload.providerVideoId).catch(() => undefined);
    throw toVideoHttpError(error);
  }
}

const adminVideoSelect = {
  id: true,
  lessonId: true,
  provider: true,
  providerVideoId: true,
  status: true,
  uploadMethod: true,
  providerState: true,
  durationSeconds: true,
  uploadExpiresAt: true,
  readyAt: true,
  failedAt: true,
  deletedAt: true,
  errorCode: true,
  lastSyncedAt: true,
  createdAt: true,
  updatedAt: true,
  activeForLesson: { select: { id: true } }
} as const;

function toAdminVideo<T extends { activeForLesson: { id: string } | null }>(asset: T) {
  const { activeForLesson, ...rest } = asset;
  return { ...rest, isActive: activeForLesson !== null };
}

export async function getVideoAssetForAdmin(videoAssetId: string) {
  const prisma = requirePrismaClient();
  const asset = await runDb(() =>
    prisma.videoAsset.findUnique({ where: { id: videoAssetId }, select: adminVideoSelect })
  );
  if (!asset) throw new HttpError(404, "Video not found");
  return toAdminVideo(asset);
}

/**
 * Applies provider status to the stored asset. Idempotent: repeated or stale
 * reports leave the record unchanged. When a video becomes READY it becomes
 * the lesson's active video unless a newer asset is already active.
 */
export async function applyProviderVideoStatus(
  providerVideoId: string,
  details: ProviderVideoDetails
): Promise<{ matched: boolean; status: VideoAssetStatus | null; changed: boolean }> {
  const prisma = requirePrismaClient();

  return runDb(() =>
    prisma.$transaction(async (tx) => {
      const asset = await tx.videoAsset.findUnique({
        where: {
          provider_providerVideoId: { provider: "CLOUDFLARE_STREAM", providerVideoId }
        },
        select: { id: true, lessonId: true, status: true, createdAt: true }
      });
      if (!asset) return { matched: false, status: null, changed: false };

      const now = new Date();
      const next = nextVideoStatus(asset.status, details.state);
      if (!next) {
        await tx.videoAsset.update({
          where: { id: asset.id },
          data: { lastSyncedAt: now, providerState: details.rawState?.slice(0, 32) ?? null }
        });
        return { matched: true, status: asset.status, changed: false };
      }

      const updated = await tx.videoAsset.updateMany({
        where: { id: asset.id, status: asset.status },
        data: {
          status: next,
          providerState: details.rawState?.slice(0, 32) ?? null,
          lastSyncedAt: now,
          ...(next === "READY"
            ? {
                readyAt: now,
                durationSeconds: details.durationSeconds,
                thumbnailUrl: details.thumbnailUrl,
                errorCode: null
              }
            : {}),
          ...(next === "FAILED"
            ? { failedAt: now, errorCode: details.errorCode?.slice(0, 100) ?? "UNKNOWN" }
            : {})
        }
      });
      if (updated.count !== 1) {
        // A concurrent update already moved this asset on.
        return { matched: true, status: asset.status, changed: false };
      }

      if (next === "READY") {
        const lesson = await tx.lesson.findUnique({
          where: { id: asset.lessonId },
          select: { activeVideoAsset: { select: { createdAt: true, status: true } } }
        });
        const current = lesson?.activeVideoAsset;
        if (!current || current.status !== "READY" || current.createdAt <= asset.createdAt) {
          await tx.lesson.update({
            where: { id: asset.lessonId },
            data: {
              activeVideoAssetId: asset.id,
              ...(details.durationSeconds !== null
                ? { durationSeconds: details.durationSeconds }
                : {})
            }
          });
        }
      }

      return { matched: true, status: next, changed: true };
    })
  );
}

/**
 * Applies provider status, first making sure a ready video requires a signed
 * token and is limited to the configured origins. A ready video whose
 * protection cannot be applied is not marked READY.
 */
export async function confirmAndApplyProviderStatus(details: ProviderVideoDetails) {
  if (details.state === "ready" && !details.playbackProtected) {
    try {
      await requireVideoProvider().requireSignedPlayback(details.providerVideoId);
    } catch (error) {
      throw toVideoHttpError(error);
    }
  }
  return applyProviderVideoStatus(details.providerVideoId, details);
}

/** Pulls the latest status from the provider (used when webhooks are delayed). */
export async function syncVideoAsset(videoAssetId: string) {
  const prisma = requirePrismaClient();
  const asset = await runDb(() =>
    prisma.videoAsset.findUnique({
      where: { id: videoAssetId },
      select: { providerVideoId: true, status: true }
    })
  );
  if (!asset) throw new HttpError(404, "Video not found");

  if (asset.status !== "DELETED") {
    let details: ProviderVideoDetails | null;
    try {
      details = await requireVideoProvider().getVideo(asset.providerVideoId);
    } catch (error) {
      throw toVideoHttpError(error);
    }
    if (details) {
      await confirmAndApplyProviderStatus(details);
    }
  }

  return getVideoAssetForAdmin(videoAssetId);
}

/** Deletes the provider video first, then records the deletion. Safe to retry. */
export async function deleteVideoAsset(videoAssetId: string): Promise<void> {
  const prisma = requirePrismaClient();
  const asset = await runDb(() =>
    prisma.videoAsset.findUnique({
      where: { id: videoAssetId },
      select: { id: true, providerVideoId: true, status: true }
    })
  );
  if (!asset) throw new HttpError(404, "Video not found");
  if (asset.status === "DELETED") return;

  try {
    await requireVideoProvider().deleteVideo(asset.providerVideoId);
  } catch (error) {
    throw toVideoHttpError(error);
  }

  await runDb(() =>
    prisma.$transaction(async (tx) => {
      await tx.lesson.updateMany({
        where: { activeVideoAssetId: asset.id },
        data: { activeVideoAssetId: null }
      });
      await tx.videoAsset.update({
        where: { id: asset.id },
        data: { status: "DELETED", deletedAt: new Date() }
      });
    })
  );
}
