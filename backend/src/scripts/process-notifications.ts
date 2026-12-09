import { disconnectPrisma } from "../database/prisma.js";
import { getEmailProvider } from "../services/email.service.js";
import { processNotificationOutbox } from "../services/notification.service.js";

async function main(): Promise<void> {
  const provider = getEmailProvider();
  if (!provider) {
    console.error("Email notifications are not configured or disabled.");
    process.exitCode = 1;
    return;
  }

  const result = await processNotificationOutbox(provider);
  console.log(
    `Notification outbox processed=${result.processed} sent=${result.sent} failed=${result.failed} retried=${result.retried}`
  );
}

main()
  .catch(() => {
    console.error("Notification outbox worker failed.");
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectPrisma();
  });
