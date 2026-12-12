import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./database/prisma.js", async () => {
  const { HttpError } = await import("./errors/http-error.js");
  const getPrismaClient = vi.fn();
  return {
    getPrismaClient,
    requirePrismaClient: () => {
      const client = getPrismaClient();
      if (!client) throw new HttpError(503, "Service is temporarily unavailable");
      return client;
    }
  };
});
vi.mock("./services/video/video.provider.js", () => ({ requireVideoProvider: vi.fn() }));

import { getPrismaClient } from "./database/prisma.js";
import { requireVideoProvider } from "./services/video/video.provider.js";
import {
  applyProviderVideoStatus,
  confirmAndApplyProviderStatus,
  createLessonVideoUpload,
  deleteVideoAsset,
  nextVideoStatus
} from "./services/video/video.service.js";
import { VideoProviderError, type ProviderVideoDetails } from "./services/video/video.types.js";

const UID = "ea95132c15732412d22c1476fa83f27a";
const mockedPrisma = vi.mocked(getPrismaClient);
const mockedProvider = vi.mocked(requireVideoProvider);

const provider = {
  createDirectUpload: vi.fn(),
  getVideo: vi.fn(),
  deleteVideo: vi.fn(),
  requireSignedPlayback: vi.fn(),
  createPlaybackAuthorization: vi.fn()
};

function details(overrides: Partial<ProviderVideoDetails> = {}): ProviderVideoDetails {
  return {
    providerVideoId: UID,
    state: "ready",
    rawState: "ready",
    readyToStream: true,
    durationSeconds: 300,
    thumbnailUrl: null,
    requireSignedUrls: true,
    allowedOrigins: ["rayatva.com"],
    playbackProtected: true,
    errorCode: null,
    ...overrides
  };
}

beforeEach(() => {
  mockedPrisma.mockReset();
  mockedProvider.mockReset();
  mockedProvider.mockReturnValue(provider);
  Object.values(provider).forEach((fn) => fn.mockReset());
});

describe("nextVideoStatus", () => {
  it.each([
    ["PENDING_UPLOAD", "processing", "PROCESSING"],
    ["PENDING_UPLOAD", "ready", "READY"],
    ["PROCESSING", "ready", "READY"],
    ["PROCESSING", "error", "FAILED"],
    ["PENDING_UPLOAD", "error", "FAILED"],
    ["READY", "ready", null],
    ["READY", "processing", null],
    ["READY", "error", null],
    ["FAILED", "processing", null],
    ["PROCESSING", "processing", null],
    ["DELETED", "ready", null],
    ["PROCESSING", "unknown", null],
    ["PROCESSING", "pending_upload", null]
  ] as const)("%s + provider %s -> %s", (current, providerState, expected) => {
    expect(nextVideoStatus(current, providerState)).toBe(expected);
  });
});

describe("createLessonVideoUpload", () => {
  const input = {
    lessonId: "lesson1",
    adminUserId: "admin1",
    method: "TUS" as const,
    uploadLengthBytes: 500_000_000
  };

  function prismaWith(lesson: unknown, create = vi.fn().mockResolvedValue({ id: "asset1" })) {
    const client = {
      lesson: { findUnique: vi.fn().mockResolvedValue(lesson) },
      videoAsset: { create }
    };
    mockedPrisma.mockReturnValue(client as never);
    return client;
  }

  it("creates a provider upload and records a pending asset", async () => {
    const client = prismaWith({ id: "lesson1", type: "VIDEO" });
    provider.createDirectUpload.mockResolvedValue({
      method: "TUS",
      providerVideoId: UID,
      uploadUrl: "https://upload.example/tus/1",
      expiresAt: new Date("2026-12-11T12:00:00Z")
    });

    const session = await createLessonVideoUpload(input);

    expect(session).toMatchObject({
      videoAssetId: "asset1",
      method: "TUS",
      uploadUrl: "https://upload.example/tus/1"
    });
    expect(provider.createDirectUpload).toHaveBeenCalledWith(
      expect.objectContaining({
        method: "TUS",
        uploadLengthBytes: 500_000_000,
        creator: "admin1",
        metadata: { lessonId: "lesson1" }
      })
    );
    const created = client.videoAsset.create.mock.calls[0][0].data;
    expect(created).toMatchObject({
      lessonId: "lesson1",
      providerVideoId: UID,
      status: "PENDING_UPLOAD",
      createdById: "admin1"
    });
    // The temporary upload URL is never persisted.
    expect(JSON.stringify(created)).not.toContain("upload.example");
  });

  it("returns 404 for unknown lessons", async () => {
    prismaWith(null);
    await expect(createLessonVideoUpload(input)).rejects.toMatchObject({ statusCode: 404 });
    expect(provider.createDirectUpload).not.toHaveBeenCalled();
  });

  it("refuses non-video lessons", async () => {
    prismaWith({ id: "lesson1", type: "RESOURCE" });
    await expect(createLessonVideoUpload(input)).rejects.toMatchObject({ statusCode: 409 });
  });

  it("requires tus for files over 200 MB", async () => {
    await expect(
      createLessonVideoUpload({ ...input, method: "BASIC", uploadLengthBytes: 300 * 1024 * 1024 })
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it("reports an unconfigured provider as 503", async () => {
    prismaWith({ id: "lesson1", type: "VIDEO" });
    mockedProvider.mockImplementation(() => {
      throw new VideoProviderError("NOT_CONFIGURED", false);
    });
    await expect(createLessonVideoUpload(input)).rejects.toMatchObject({ statusCode: 503 });
  });

  it("reports provider failures without leaking details", async () => {
    prismaWith({ id: "lesson1", type: "VIDEO" });
    provider.createDirectUpload.mockRejectedValue(
      new VideoProviderError("AUTHENTICATION_FAILED", false, 403)
    );
    await expect(createLessonVideoUpload(input)).rejects.toMatchObject({
      statusCode: 502,
      message: "Video service request failed"
    });
  });

  it("deletes the provider video if the asset cannot be recorded", async () => {
    prismaWith(
      { id: "lesson1", type: "VIDEO" },
      vi.fn().mockRejectedValue(Object.assign(new Error("db"), { code: "P1001" }))
    );
    provider.createDirectUpload.mockResolvedValue({
      method: "TUS",
      providerVideoId: UID,
      uploadUrl: "https://upload.example/tus/1",
      expiresAt: new Date()
    });
    provider.deleteVideo.mockResolvedValue(undefined);

    await expect(createLessonVideoUpload(input)).rejects.toMatchObject({ statusCode: 503 });
    expect(provider.deleteVideo).toHaveBeenCalledWith(UID);
  });

  it("returns 503 when the database is not configured", async () => {
    mockedPrisma.mockReturnValue(null);
    await expect(createLessonVideoUpload(input)).rejects.toMatchObject({ statusCode: 503 });
  });
});

describe("applyProviderVideoStatus", () => {
  function prismaWithAsset(asset: unknown, activeVideoAsset: unknown = null, count = 1) {
    const tx = {
      videoAsset: {
        findUnique: vi.fn().mockResolvedValue(asset),
        update: vi.fn().mockResolvedValue({}),
        updateMany: vi.fn().mockResolvedValue({ count })
      },
      lesson: {
        findUnique: vi.fn().mockResolvedValue({ activeVideoAsset }),
        update: vi.fn().mockResolvedValue({})
      }
    };
    mockedPrisma.mockReturnValue({
      $transaction: vi.fn(async (callback: (client: typeof tx) => unknown) => callback(tx))
    } as never);
    return tx;
  }

  const asset = {
    id: "asset1",
    lessonId: "lesson1",
    status: "PROCESSING",
    createdAt: new Date("2026-12-10T00:00:00Z")
  };

  it("ignores unknown provider videos", async () => {
    const tx = prismaWithAsset(null);
    await expect(applyProviderVideoStatus(UID, details())).resolves.toEqual({
      matched: false,
      status: null,
      changed: false
    });
    expect(tx.videoAsset.updateMany).not.toHaveBeenCalled();
  });

  it("marks a ready video and makes it the lesson's active video", async () => {
    const tx = prismaWithAsset(asset);
    const result = await applyProviderVideoStatus(UID, details());

    expect(result).toEqual({ matched: true, status: "READY", changed: true });
    expect(tx.videoAsset.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "asset1", status: "PROCESSING" },
        data: expect.objectContaining({ status: "READY", durationSeconds: 300 })
      })
    );
    expect(tx.lesson.update).toHaveBeenCalledWith({
      where: { id: "lesson1" },
      data: { activeVideoAssetId: "asset1", durationSeconds: 300 }
    });
  });

  it("does not replace a newer active video", async () => {
    const tx = prismaWithAsset(asset, {
      status: "READY",
      createdAt: new Date("2026-12-11T00:00:00Z")
    });
    await applyProviderVideoStatus(UID, details());
    expect(tx.lesson.update).not.toHaveBeenCalled();
  });

  it("is idempotent for repeated ready events", async () => {
    const tx = prismaWithAsset({ ...asset, status: "READY" });
    const result = await applyProviderVideoStatus(UID, details());
    expect(result.changed).toBe(false);
    expect(tx.videoAsset.updateMany).not.toHaveBeenCalled();
    expect(tx.lesson.update).not.toHaveBeenCalled();
  });

  it("records failures with the provider error code", async () => {
    const tx = prismaWithAsset(asset);
    await applyProviderVideoStatus(
      UID,
      details({ state: "error", rawState: "error", errorCode: "ERR_NON_VIDEO" })
    );
    expect(tx.videoAsset.updateMany.mock.calls[0][0].data).toMatchObject({
      status: "FAILED",
      errorCode: "ERR_NON_VIDEO"
    });
  });

  it("treats a lost concurrent update as unchanged", async () => {
    const tx = prismaWithAsset(asset, null, 0);
    const result = await applyProviderVideoStatus(UID, details());
    expect(result.changed).toBe(false);
    expect(tx.lesson.update).not.toHaveBeenCalled();
  });
});

describe("deleteVideoAsset", () => {
  it("deletes at the provider, then clears the active reference", async () => {
    const tx = {
      lesson: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
      videoAsset: { update: vi.fn().mockResolvedValue({}) }
    };
    mockedPrisma.mockReturnValue({
      videoAsset: {
        findUnique: vi
          .fn()
          .mockResolvedValue({ id: "asset1", providerVideoId: UID, status: "READY" })
      },
      $transaction: vi.fn(async (callback: (client: typeof tx) => unknown) => callback(tx))
    } as never);
    provider.deleteVideo.mockResolvedValue(undefined);

    await deleteVideoAsset("asset1");

    expect(provider.deleteVideo).toHaveBeenCalledWith(UID);
    expect(tx.lesson.updateMany).toHaveBeenCalledWith({
      where: { activeVideoAssetId: "asset1" },
      data: { activeVideoAssetId: null }
    });
    expect(tx.videoAsset.update.mock.calls[0][0].data.status).toBe("DELETED");
  });

  it("keeps the record unchanged when the provider delete fails", async () => {
    const transaction = vi.fn();
    mockedPrisma.mockReturnValue({
      videoAsset: {
        findUnique: vi
          .fn()
          .mockResolvedValue({ id: "asset1", providerVideoId: UID, status: "READY" })
      },
      $transaction: transaction
    } as never);
    provider.deleteVideo.mockRejectedValue(new VideoProviderError("PROVIDER_ERROR", true, 500));

    await expect(deleteVideoAsset("asset1")).rejects.toMatchObject({ statusCode: 502 });
    expect(transaction).not.toHaveBeenCalled();
  });
});

describe("confirmAndApplyProviderStatus", () => {
  function prismaWithoutAsset() {
    const tx = {
      videoAsset: { findUnique: vi.fn().mockResolvedValue(null) }
    };
    mockedPrisma.mockReturnValue({
      $transaction: vi.fn(async (callback: (client: typeof tx) => unknown) => callback(tx))
    } as never);
  }

  it("enforces signed playback before accepting an unprotected ready video", async () => {
    prismaWithoutAsset();
    provider.requireSignedPlayback.mockResolvedValue(undefined);
    await confirmAndApplyProviderStatus(
      details({ requireSignedUrls: false, playbackProtected: false })
    );
    expect(provider.requireSignedPlayback).toHaveBeenCalledWith(UID);
  });

  it("does not mark a video ready when protection cannot be enforced", async () => {
    const transaction = vi.fn();
    mockedPrisma.mockReturnValue({ $transaction: transaction } as never);
    provider.requireSignedPlayback.mockRejectedValue(
      new VideoProviderError("PROVIDER_ERROR", true, 500)
    );
    await expect(
      confirmAndApplyProviderStatus(details({ requireSignedUrls: false, playbackProtected: false }))
    ).rejects.toMatchObject({ statusCode: 502 });
    expect(transaction).not.toHaveBeenCalled();
  });

  it("enforces protection when signed URLs are on but origins are missing", async () => {
    prismaWithoutAsset();
    provider.requireSignedPlayback.mockResolvedValue(undefined);
    await confirmAndApplyProviderStatus(details({ allowedOrigins: [], playbackProtected: false }));
    expect(provider.requireSignedPlayback).toHaveBeenCalledWith(UID);
  });

  it("skips enforcement for already protected videos", async () => {
    prismaWithoutAsset();
    await confirmAndApplyProviderStatus(details());
    expect(provider.requireSignedPlayback).not.toHaveBeenCalled();
  });
});
