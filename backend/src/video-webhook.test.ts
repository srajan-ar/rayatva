import { createHmac } from "node:crypto";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./config/env.js", async (importOriginal) => {
  const original = await importOriginal<typeof import("./config/env.js")>();
  return {
    ...original,
    env: {
      ...original.env,
      CLOUDFLARE_STREAM_ENABLED: true,
      CLOUDFLARE_STREAM_WEBHOOK_SECRET: "test-webhook-secret",
      CLOUDFLARE_STREAM_WEBHOOK_TOLERANCE_SECONDS: 300
    }
  };
});
vi.mock("./services/video/video.service.js", () => ({
  confirmAndApplyProviderStatus: vi.fn()
}));
vi.mock("./services/video/video.provider.js", () => ({ requireVideoProvider: vi.fn() }));

import app from "./app.js";
import { requireVideoProvider } from "./services/video/video.provider.js";
import { confirmAndApplyProviderStatus } from "./services/video/video.service.js";
import { verifyStreamWebhookSignature } from "./services/video/video.webhook.js";
import { VideoProviderError } from "./services/video/video.types.js";

const SECRET = "test-webhook-secret";
const UID = "dd5d531a12de0c724bd1275a3b2bc9c6";

function sign(body: string, time = Math.floor(Date.now() / 1000), secret = SECRET) {
  const sig = createHmac("sha256", secret).update(`${time}.${body}`).digest("hex");
  return `time=${time},sig1=${sig}`;
}

describe("verifyStreamWebhookSignature", () => {
  const body = Buffer.from('{"uid":"x"}');
  const now = 1_700_000_000;

  it("accepts a valid signature", () => {
    expect(verifyStreamWebhookSignature(body, sign(body.toString(), now), SECRET, 300, now)).toBe(
      true
    );
  });

  it("rejects a modified body", () => {
    const header = sign(body.toString(), now);
    expect(verifyStreamWebhookSignature(Buffer.from('{"uid":"y"}'), header, SECRET, 300, now)).toBe(
      false
    );
  });

  it("rejects the wrong secret", () => {
    const header = sign(body.toString(), now, "other-secret");
    expect(verifyStreamWebhookSignature(body, header, SECRET, 300, now)).toBe(false);
  });

  it("rejects stale and future timestamps", () => {
    expect(
      verifyStreamWebhookSignature(body, sign(body.toString(), now - 301), SECRET, 300, now)
    ).toBe(false);
    expect(
      verifyStreamWebhookSignature(body, sign(body.toString(), now + 301), SECRET, 300, now)
    ).toBe(false);
  });

  it.each([
    undefined,
    "",
    "time=abc,sig1=00",
    `sig1=${"a".repeat(64)}`,
    `time=${now}`,
    `time=${now},sig1=${"z".repeat(64)}`,
    `time=${now},sig1=${"a".repeat(10)}`
  ])("rejects malformed header %s", (header) => {
    expect(verifyStreamWebhookSignature(body, header, SECRET, 300, now)).toBe(false);
  });
});

describe("POST /api/v1/webhooks/cloudflare-stream", () => {
  const provider = { getVideo: vi.fn() };
  const applied = vi.mocked(confirmAndApplyProviderStatus);

  beforeEach(() => {
    provider.getVideo.mockReset();
    applied.mockReset();
    applied.mockResolvedValue({ matched: true, status: "READY", changed: true });
    vi.mocked(requireVideoProvider).mockReturnValue(provider as never);
  });

  function post(body: string, header?: string) {
    const req = request(app)
      .post("/api/v1/webhooks/cloudflare-stream")
      .set("Content-Type", "application/json");
    if (header) req.set("Webhook-Signature", header);
    return req.send(body);
  }

  const readyBody = JSON.stringify({
    uid: UID,
    readyToStream: true,
    status: { state: "ready", pctComplete: "100.000000" },
    duration: 61.2,
    meta: { lessonId: "lesson1" }
  });

  it("rejects unsigned requests", async () => {
    const response = await post(readyBody);
    expect(response.status).toBe(401);
    expect(applied).not.toHaveBeenCalled();
  });

  it("rejects forged signatures", async () => {
    const response = await post(readyBody, sign(readyBody, undefined, "attacker"));
    expect(response.status).toBe(401);
    expect(applied).not.toHaveBeenCalled();
  });

  it("confirms ready events with the provider before applying", async () => {
    const confirmed = {
      providerVideoId: UID,
      state: "ready",
      rawState: "ready",
      readyToStream: true,
      durationSeconds: 61,
      thumbnailUrl: null,
      requireSignedUrls: true,
      allowedOrigins: [],
      playbackProtected: true,
      errorCode: null
    };
    provider.getVideo.mockResolvedValue(confirmed);

    const response = await post(readyBody, sign(readyBody));

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ success: true });
    expect(provider.getVideo).toHaveBeenCalledWith(UID);
    expect(applied).toHaveBeenCalledWith(confirmed);
  });

  it("applies error events from the signed payload", async () => {
    const body = JSON.stringify({
      uid: UID,
      readyToStream: false,
      status: { state: "error", errorReasonCode: "ERR_DURATION_EXCEED_CONSTRAINT" }
    });
    const response = await post(body, sign(body));

    expect(response.status).toBe(200);
    expect(provider.getVideo).not.toHaveBeenCalled();
    expect(applied).toHaveBeenCalledWith(
      expect.objectContaining({ state: "error", errorCode: "ERR_DURATION_EXCEED_CONSTRAINT" })
    );
  });

  it("acknowledges unknown videos without changes", async () => {
    applied.mockResolvedValue({ matched: false, status: null, changed: false });
    const body = JSON.stringify({ uid: UID, status: { state: "error" } });
    const response = await post(body, sign(body));
    expect(response.status).toBe(200);
  });

  it("acknowledges ready events for videos the provider no longer has", async () => {
    provider.getVideo.mockResolvedValue(null);
    const response = await post(readyBody, sign(readyBody));
    expect(response.status).toBe(200);
    expect(applied).not.toHaveBeenCalled();
  });

  it("handles repeated deliveries idempotently", async () => {
    provider.getVideo.mockResolvedValue({ providerVideoId: UID, state: "ready" });
    applied
      .mockResolvedValueOnce({ matched: true, status: "READY", changed: true })
      .mockResolvedValueOnce({ matched: true, status: "READY", changed: false });
    const header = sign(readyBody);

    expect((await post(readyBody, header)).status).toBe(200);
    expect((await post(readyBody, header)).status).toBe(200);
  });

  it.each([
    ["invalid JSON", "{not json"],
    ["missing uid", JSON.stringify({ status: { state: "ready" } })],
    ["invalid uid", JSON.stringify({ uid: "../../x", status: { state: "ready" } })]
  ])("rejects %s", async (_label, body) => {
    const response = await post(body, sign(body));
    expect(response.status).toBe(400);
  });

  it("returns 503 when the provider cannot confirm readiness so delivery is retried", async () => {
    provider.getVideo.mockRejectedValue(new VideoProviderError("TIMEOUT", true));
    const response = await post(readyBody, sign(readyBody));
    expect(response.status).toBe(503);
    expect(applied).not.toHaveBeenCalled();
  });

  it("does not echo the payload in responses", async () => {
    provider.getVideo.mockResolvedValue({ providerVideoId: UID, state: "ready" });
    const response = await post(readyBody, sign(readyBody));
    expect(JSON.stringify(response.body)).not.toContain(UID);
  });
});
