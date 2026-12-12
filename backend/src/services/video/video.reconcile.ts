import { requirePrismaClient } from "../../database/prisma.js";
import { requireVideoProvider } from "./video.provider.js";
import { confirmAndApplyProviderStatus } from "./video.service.js";

/** Extra time after an upload URL expires before a never-started upload is failed. */
export const UPLOAD_EXPIRY_GRACE_MS = 10 * 60 * 1000;

export interface ReconcileResult {
  checked: number;
  changed: number;
  expired: number;
  errors: number;
}

/**
 * Re-checks videos still waiting on Cloudflare. Webhook retry behaviour is
 * not documented, so this job makes sure a missed webhook cannot leave a
 * video stuck in PENDING_UPLOAD or PROCESSING. Safe to run repeatedly.
 */
export async function reconcileVideoAssets(
  options: { staleAfterMs?: number; batchSize?: number; now?: Date } = {}
): Promise<ReconcileResult> {
  const prisma = requirePrismaClient();
  const provider = requireVideoProvider();
  const now = options.now ?? new Date();
  const staleBefore = new Date(now.getTime() - (options.staleAfterMs ?? 5 * 60 * 1000));

  const assets = await prisma.videoAsset.findMany({
    where: {
      status: { in: ["PENDING_UPLOAD", "PROCESSING"] },
      createdAt: { lt: staleBefore },
      OR: [{ lastSyncedAt: null }, { lastSyncedAt: { lt: staleBefore } }]
    },
    orderBy: [{ lastSyncedAt: { sort: "asc", nulls: "first" } }, { createdAt: "asc" }],
    take: options.batchSize ?? 50,
    select: { id: true, providerVideoId: true, status: true, uploadExpiresAt: true }
  });

  const result: ReconcileResult = { checked: 0, changed: 0, expired: 0, errors: 0 };

  for (const asset of assets) {
    result.checked += 1;
    try {
      const details = await provider.getVideo(asset.providerVideoId);
      const uploadAbandoned =
        asset.uploadExpiresAt !== null &&
        asset.uploadExpiresAt.getTime() + UPLOAD_EXPIRY_GRACE_MS < now.getTime() &&
        (details === null || details.state === "pending_upload");

      if (uploadAbandoned || (details === null && asset.status === "PROCESSING")) {
        const updated = await prisma.videoAsset.updateMany({
          where: { id: asset.id, status: asset.status },
          data: {
            status: "FAILED",
            failedAt: now,
            lastSyncedAt: now,
            errorCode:
              details === null && !uploadAbandoned ? "PROVIDER_VIDEO_MISSING" : "UPLOAD_EXPIRED"
          }
        });
        if (updated.count === 1) result.expired += 1;
        if (details) await provider.deleteVideo(asset.providerVideoId).catch(() => undefined);
        continue;
      }

      if (details) {
        const outcome = await confirmAndApplyProviderStatus(details);
        if (outcome.changed) result.changed += 1;
      } else {
        await prisma.videoAsset.update({ where: { id: asset.id }, data: { lastSyncedAt: now } });
      }
    } catch {
      result.errors += 1;
    }
  }

  return result;
}
