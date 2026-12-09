import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./database/prisma.js", () => ({
  getPrismaClient: vi.fn()
}));

import { getPrismaClient } from "./database/prisma.js";
import { createEnquiry } from "./services/enquiry.service.js";

const mockedGetPrismaClient = vi.mocked(getPrismaClient);

const input = {
  service: "DIGITAL_MARKETING" as const,
  name: "Alex Morgan",
  email: "alex@example.com",
  phone: "",
  message: "Project details"
};

describe("createEnquiry transaction", () => {
  beforeEach(() => mockedGetPrismaClient.mockReset());

  it("creates the enquiry and notification outbox atomically", async () => {
    const enquiryCreate = vi.fn().mockResolvedValue({
      id: "enquiry-1",
      service: "DIGITAL_MARKETING",
      name: "Alex Morgan",
      email: "alex@example.com",
      phone: null,
      message: "Project details",
      status: "NEW",
      createdAt: new Date("2026-12-10T00:00:00.000Z")
    });
    const outboxCreate = vi.fn().mockResolvedValue({ id: "outbox-1" });

    mockedGetPrismaClient.mockReturnValue({
      $transaction: vi.fn(async (callback) =>
        callback({
          enquiry: { create: enquiryCreate },
          notificationOutbox: { create: outboxCreate }
        })
      )
    } as never);

    const result = await createEnquiry(input);

    expect(result.id).toBe("enquiry-1");
    expect(enquiryCreate).toHaveBeenCalledOnce();
    expect(outboxCreate).toHaveBeenCalledWith({
      data: {
        enquiryId: "enquiry-1",
        status: "PENDING",
        nextAttemptAt: expect.any(Date)
      }
    });
  });

  it("returns an unavailable database response when outbox persistence fails", async () => {
    mockedGetPrismaClient.mockReturnValue({
      $transaction: vi.fn(async () => {
        throw { code: "P1001" };
      })
    } as never);

    await expect(createEnquiry(input)).rejects.toMatchObject({ statusCode: 503 });
  });
});
