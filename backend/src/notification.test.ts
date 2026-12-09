import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./database/prisma.js", () => ({
  getPrismaClient: vi.fn()
}));

import { getPrismaClient } from "./database/prisma.js";
import {
  calculateRetrySchedule,
  processNotificationOutbox
} from "./services/notification.service.js";

const mockedGetPrismaClient = vi.mocked(getPrismaClient);

const job = {
  id: "outbox-1",
  status: "PENDING",
  attempts: 0,
  maxAttempts: 5,
  enquiry: {
    id: "enquiry-1",
    service: "DIGITAL_MARKETING",
    name: "Alex Morgan",
    email: "alex@example.com",
    phone: null,
    message: "Project details",
    createdAt: new Date("2026-12-10T00:00:00.000Z")
  }
};

describe("notification retry lifecycle", () => {
  beforeEach(() => mockedGetPrismaClient.mockReset());

  it("uses bounded exponential backoff", () => {
    expect(calculateRetrySchedule(1, 5)).toMatchObject({ exhausted: false, delayMs: 60_000 });
    expect(calculateRetrySchedule(2, 5)).toMatchObject({ exhausted: false, delayMs: 120_000 });
    expect(calculateRetrySchedule(3, 5)).toMatchObject({ exhausted: false, delayMs: 240_000 });
  });

  it("marks retry exhaustion terminal", () => {
    expect(calculateRetrySchedule(5, 5)).toMatchObject({
      exhausted: true,
      delayMs: 0,
      nextAttemptAt: null
    });
  });

  it("allows only one worker to claim a notification", async () => {
    const provider = {
      sendEnquiry: vi.fn().mockResolvedValue({ accepted: true, providerMessageId: "msg-1" })
    };
    const staleUpdateMany = vi.fn().mockResolvedValue({ count: 0 });
    const claimUpdateMany = vi
      .fn()
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 });

    let claimCall = 0;
    mockedGetPrismaClient.mockReturnValue({
      notificationOutbox: {
        updateMany: vi.fn().mockImplementation(() => {
          if (claimCall % 2 === 0) {
            claimCall += 1;
            return staleUpdateMany();
          }
          claimCall += 1;
          return claimUpdateMany();
        }),
        findMany: vi.fn().mockResolvedValue([job]),
        update: vi.fn().mockResolvedValue(job)
      }
    } as never);

    await processNotificationOutbox(provider);
    await processNotificationOutbox(provider);

    expect(provider.sendEnquiry).toHaveBeenCalledOnce();
  });

  it("requeues stale SENDING jobs for worker restart recovery", async () => {
    const staleUpdate = vi.fn().mockResolvedValue({ count: 1 });
    mockedGetPrismaClient.mockReturnValue({
      notificationOutbox: {
        updateMany: staleUpdate,
        findMany: vi.fn().mockResolvedValue([])
      }
    } as never);

    const provider = { sendEnquiry: vi.fn() };
    const result = await processNotificationOutbox(provider);

    expect(staleUpdate).toHaveBeenCalled();
    expect(result.processed).toBe(0);
  });
});
