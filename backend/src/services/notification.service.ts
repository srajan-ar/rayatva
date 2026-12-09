import { getPrismaClient } from "../database/prisma.js";
import type { EmailProvider } from "./email.types.js";

export function calculateRetrySchedule(attempt: number, maxAttempts: number) {
  const exhausted = attempt >= maxAttempts;
  const delayMs = exhausted ? 0 : Math.min(60 * 60 * 1000, 60 * 1000 * 2 ** (attempt - 1));

  return {
    exhausted,
    delayMs,
    nextAttemptAt: exhausted ? null : new Date(Date.now() + delayMs)
  };
}

export async function processNotificationOutbox(
  provider: EmailProvider,
  batchSize = 20
): Promise<{ processed: number; sent: number; failed: number; retried: number }> {
  const prisma = getPrismaClient();
  if (!prisma) {
    return { processed: 0, sent: 0, failed: 0, retried: 0 };
  }

  const now = new Date();
  await prisma.notificationOutbox.updateMany({
    where: {
      status: "SENDING",
      lastAttemptAt: { lt: new Date(now.getTime() - 15 * 60 * 1000) }
    },
    data: { status: "PENDING", nextAttemptAt: now }
  });

  const jobs = await prisma.notificationOutbox.findMany({
    where: {
      status: "PENDING",
      nextAttemptAt: { lte: now }
    },
    include: { enquiry: true },
    take: batchSize,
    orderBy: { nextAttemptAt: "asc" }
  });

  let sent = 0;
  let failed = 0;
  let retried = 0;

  for (const job of jobs) {
    const claimed = await prisma.notificationOutbox.updateMany({
      where: { id: job.id, status: "PENDING" },
      data: { status: "SENDING", attempts: { increment: 1 }, lastAttemptAt: now }
    });

    if (claimed.count !== 1) continue;

    const result = await provider.sendEnquiry({
      id: job.enquiry.id,
      service: job.enquiry.service,
      name: job.enquiry.name,
      email: job.enquiry.email,
      phone: job.enquiry.phone,
      message: job.enquiry.message,
      createdAt: job.enquiry.createdAt
    });

    const attempts = job.attempts + 1;

    if (result.accepted) {
      await prisma.notificationOutbox.update({
        where: { id: job.id },
        data: {
          status: "SENT",
          sentAt: new Date(),
          providerMessageId: result.providerMessageId?.slice(0, 255),
          lastErrorCode: null
        }
      });
      sent += 1;
      continue;
    }

    const schedule = calculateRetrySchedule(attempts, job.maxAttempts);
    const terminal = result.retryable === false || schedule.exhausted;

    await prisma.notificationOutbox.update({
      where: { id: job.id },
      data: {
        status: terminal ? "FAILED" : "PENDING",
        nextAttemptAt: terminal ? new Date() : (schedule.nextAttemptAt ?? new Date()),
        lastErrorCode: result.errorCode?.slice(0, 100) ?? "EMAIL_PROVIDER_ERROR"
      }
    });

    if (terminal) failed += 1;
    else retried += 1;
  }

  return { processed: jobs.length, sent, failed, retried };
}
