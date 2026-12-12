import { disconnectPrisma } from "../database/prisma.js";
import { getVideoProvider } from "../services/video/video.provider.js";
import { reconcileVideoAssets } from "../services/video/video.reconcile.js";

async function main(): Promise<void> {
  if (!getVideoProvider()) {
    console.error("Cloudflare Stream is not configured or disabled.");
    process.exitCode = 1;
    return;
  }

  const result = await reconcileVideoAssets();
  console.log(
    `Video sync checked=${result.checked} changed=${result.changed} expired=${result.expired} errors=${result.errors}`
  );
  if (result.errors > 0) process.exitCode = 1;
}

main()
  .catch(() => {
    console.error("Video sync worker failed.");
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectPrisma();
  });
