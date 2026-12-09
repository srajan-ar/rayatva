import { afterEach, describe, expect, it, vi } from "vitest";
import { ResendEmailProvider } from "./services/resend.email.provider.js";
import { calculateRetrySchedule } from "./services/notification.service.js";

const enquiry = {
  id: "enquiry-1",
  service: "DIGITAL_MARKETING",
  name: "Alex Morgan",
  email: "alex@example.com",
  phone: null,
  message: "Project details",
  createdAt: new Date("2026-12-09T00:00:00.000Z")
};

const config = {
  apiKey: "test-key",
  from: "notifications@example.com",
  recipients: ["team@example.com"],
  timeoutMs: 1000
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ResendEmailProvider", () => {
  it("reports provider acceptance only when Resend returns an id", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: vi.fn().mockResolvedValue({ id: "provider-message-1" })
      })
    );

    const provider = new ResendEmailProvider(config);
    const result = await provider.sendEnquiry(enquiry);

    expect(result).toEqual({ accepted: true, providerMessageId: "provider-message-1" });
  });

  it("returns a sanitized HTTP provider error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 429,
        json: vi.fn().mockResolvedValue({ message: "sensitive provider detail" })
      })
    );

    const provider = new ResendEmailProvider(config);
    const result = await provider.sendEnquiry(enquiry);

    expect(result.accepted).toBe(false);
    expect(result.errorCode).toBe("PROVIDER_HTTP_429");
  });

  it("does not accept an empty or missing provider response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: vi.fn().mockResolvedValue({})
      })
    );

    const provider = new ResendEmailProvider(config);
    const result = await provider.sendEnquiry(enquiry);

    expect(result).toEqual({
      accepted: false,
      errorCode: "PROVIDER_RESPONSE_MISSING_ID",
      retryable: true
    });
  });

  it("reports a timeout", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(
        (_url, init) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => {
              reject(new DOMException("The operation was aborted", "AbortError"));
            });
          })
      )
    );

    const provider = new ResendEmailProvider({ ...config, timeoutMs: 10 });
    const result = await provider.sendEnquiry(enquiry);

    expect(result).toEqual({ accepted: false, errorCode: "EMAIL_TIMEOUT", retryable: true });
  });

  it("marks permanent HTTP failures as non-retryable", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 422,
        json: vi.fn().mockResolvedValue({ message: "invalid recipient" })
      })
    );

    const provider = new ResendEmailProvider(config);
    const result = await provider.sendEnquiry(enquiry);

    expect(result.retryable).toBe(false);
  });
});

describe("notification retry schedule", () => {
  it("uses exponential backoff until max attempts", () => {
    expect(calculateRetrySchedule(1, 5).delayMs).toBe(60_000);
    expect(calculateRetrySchedule(2, 5).delayMs).toBe(120_000);
    expect(calculateRetrySchedule(5, 5).exhausted).toBe(true);
  });
});
