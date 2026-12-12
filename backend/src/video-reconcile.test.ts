import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./database/prisma.js", () => ({ requirePrismaClient: vi.fn() }));
vi.mock("./services/video/video.provider.js", () => ({ requireVideoProvider: vi.fn() }));
vi.mock("./services/video/video.service.js", () => ({ confirmAndApplyProviderStatus: vi.fn() }));

import { requirePrismaClient } from "./database/prisma.js";
import { requireVideoProvider } from "./services/video/video.provider.js";
import { confirmAndApplyProviderStatus } from "./services/video/video.service.js";
import { reconcileVideoAssets } from "./services/video/video.reconcile.js";

const UID = "ea95132c15732412d22c1476fa83f27a";
const now = new Date("2026-12-12T12:00:00Z");
const provider = { getVideo: vi.fn(), deleteVideo: vi.fn() };
const db = { videoAsset: { findMany: vi.fn(), updateMany: vi.fn(), update: vi.fn() } };
const applied = vi.mocked(confirmAndApplyProviderStatus);

function asset(overrides: Record<string, unknown> = {}) {
  return {
    id: "asset1",
    providerVideoId: UID,
    status: "PENDING_UPLOAD",
    uploadExpiresAt: new Date(now.getTime() - 60 * 60 * 1000),
    ...overrides
  };
}

beforeEach(() => {
  provider.getVideo.mockReset();
  provider.deleteVideo.mockReset().mockResolvedValue(undefined);
  Object.values(db.videoAsset).forEach((fn) => fn.mockReset());
  db.videoAsset.updateMany.mockResolvedValue({ count: 1 });
  applied.mockReset().mockResolvedValue({ matched: true, status: "READY", changed: true });
  vi.mocked(requirePrismaClient).mockReturnValue(db as never);
  vi.mocked(requireVideoProvider).mockReturnValue(provider as never);
});

describe("reconcileVideoAssets", () => {
  it("only selects stale pending or processing assets", async () => {
    db.videoAsset.findMany.mockResolvedValue([]);
    await reconcileVideoAssets({ now });
    const where = db.videoAsset.findMany.mock.calls[0][0].where;
    expect(where.status).toEqual({ in: ["PENDING_UPLOAD", "PROCESSING"] });
    expect(where.createdAt.lt).toEqual(new Date(now.getTime() - 5 * 60 * 1000));
  });

  it("applies provider status for videos that finished while the webhook was missed", async () => {
    const details = { providerVideoId: UID, state: "ready" };
    db.videoAsset.findMany.mockResolvedValue([
      asset({ status: "PROCESSING", uploadExpiresAt: null })
    ]);
    provider.getVideo.mockResolvedValue(details);

    const result = await reconcileVideoAssets({ now });

    expect(applied).toHaveBeenCalledWith(details);
    expect(result).toEqual({ checked: 1, changed: 1, expired: 0, errors: 0 });
  });

  it("fails uploads that were never started after the upload URL expired", async () => {
    db.videoAsset.findMany.mockResolvedValue([asset()]);
    provider.getVideo.mockResolvedValue({ providerVideoId: UID, state: "pending_upload" });

    const result = await reconcileVideoAssets({ now });

    expect(db.videoAsset.updateMany.mock.calls[0][0]).toMatchObject({
      where: { id: "asset1", status: "PENDING_UPLOAD" },
      data: { status: "FAILED", errorCode: "UPLOAD_EXPIRED" }
    });
    expect(provider.deleteVideo).toHaveBeenCalledWith(UID);
    expect(result.expired).toBe(1);
    expect(applied).not.toHaveBeenCalled();
  });

  it("does not expire uploads still within the grace period", async () => {
    db.videoAsset.findMany.mockResolvedValue([
      asset({ uploadExpiresAt: new Date(now.getTime() - 60 * 1000) })
    ]);
    provider.getVideo.mockResolvedValue({ providerVideoId: UID, state: "pending_upload" });
    const result = await reconcileVideoAssets({ now });
    expect(result.expired).toBe(0);
    expect(applied).toHaveBeenCalled();
  });

  it("marks processing videos missing at the provider as failed", async () => {
    db.videoAsset.findMany.mockResolvedValue([
      asset({ status: "PROCESSING", uploadExpiresAt: null })
    ]);
    provider.getVideo.mockResolvedValue(null);
    await reconcileVideoAssets({ now });
    expect(db.videoAsset.updateMany.mock.calls[0][0].data.errorCode).toBe("PROVIDER_VIDEO_MISSING");
  });

  it("keeps going when one video fails", async () => {
    db.videoAsset.findMany.mockResolvedValue([
      asset({ id: "a1", status: "PROCESSING", uploadExpiresAt: null }),
      asset({ id: "a2", status: "PROCESSING", uploadExpiresAt: null })
    ]);
    provider.getVideo
      .mockRejectedValueOnce(new Error("timeout"))
      .mockResolvedValueOnce({ providerVideoId: UID, state: "processing" });
    const result = await reconcileVideoAssets({ now });
    expect(result).toMatchObject({ checked: 2, errors: 1 });
  });
});
