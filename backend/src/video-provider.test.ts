import { generateKeyPairSync, verify } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import {
  CloudflareStreamProvider,
  mapCloudflareVideo,
  type CloudflareStreamConfig
} from "./services/video/cloudflare-stream.provider.js";
import { VideoProviderError } from "./services/video/video.types.js";

const UID = "ea95132c15732412d22c1476fa83f27a";
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();

function jsonResponse(status: number, body: unknown, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers }
  });
}

function makeProvider(fetchImpl: typeof fetch, overrides: Partial<CloudflareStreamConfig> = {}) {
  return new CloudflareStreamProvider({
    accountId: "account-1",
    apiToken: "secret-token",
    customerCode: "abc123",
    signingKeyId: "key-1",
    signingKey: Buffer.from(pem).toString("base64"),
    allowedOrigins: ["rayatva.com"],
    timeoutMs: 1000,
    fetchImpl,
    ...overrides
  });
}

async function expectProviderError(promise: Promise<unknown>, code: string, retryable: boolean) {
  const error = await promise.then(
    () => null,
    (caught: unknown) => caught
  );
  expect(error).toBeInstanceOf(VideoProviderError);
  expect((error as VideoProviderError).code).toBe(code);
  expect((error as VideoProviderError).retryable).toBe(retryable);
  expect(String((error as Error).message)).not.toContain("secret-token");
}

const uploadInput = {
  method: "BASIC" as const,
  maxDurationSeconds: 3600,
  expiresAt: new Date("2026-12-11T12:30:00.000Z"),
  metadata: { lessonId: "lesson-1" },
  creator: "user-1"
};

describe("CloudflareStreamProvider.createDirectUpload", () => {
  it("creates a basic direct upload requiring signed URLs", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(200, {
        success: true,
        errors: [],
        result: { uploadURL: "https://upload.videodelivery.net/abc", uid: UID }
      })
    );
    const provider = makeProvider(fetchMock as unknown as typeof fetch);

    const result = await provider.createDirectUpload(uploadInput);

    expect(result).toEqual({
      method: "BASIC",
      providerVideoId: UID,
      uploadUrl: "https://upload.videodelivery.net/abc",
      expiresAt: uploadInput.expiresAt
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      "https://api.cloudflare.com/client/v4/accounts/account-1/stream/direct_upload"
    );
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer secret-token");
    expect(JSON.parse(init.body as string)).toEqual({
      maxDurationSeconds: 3600,
      expiry: "2026-12-11T12:30:00.000Z",
      requireSignedURLs: true,
      allowedOrigins: ["rayatva.com"],
      meta: { lessonId: "lesson-1" },
      creator: "user-1"
    });
  });

  it("creates a tus upload using Location and stream-media-id headers", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(null, {
        status: 201,
        headers: {
          Location: "https://upload.videodelivery.net/tus/abc",
          "stream-media-id": UID
        }
      })
    );
    const provider = makeProvider(fetchMock as unknown as typeof fetch);

    const result = await provider.createDirectUpload({
      ...uploadInput,
      method: "TUS",
      uploadLengthBytes: 500_000_000
    });

    expect(result.providerVideoId).toBe(UID);
    expect(result.uploadUrl).toBe("https://upload.videodelivery.net/tus/abc");
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/stream?direct_user=true");
    const headers = init.headers as Record<string, string>;
    expect(headers["Tus-Resumable"]).toBe("1.0.0");
    expect(headers["Upload-Length"]).toBe("500000000");
    expect(headers["Upload-Metadata"]).toContain("requiresignedurls");
    expect(headers["Upload-Metadata"]).toContain(
      `maxDurationSeconds ${Buffer.from("3600").toString("base64")}`
    );
    // Undocumented tus wire format: origins are enforced through the edit API instead.
    expect(headers["Upload-Metadata"]).not.toContain("allowedorigins");
    expect(headers["Upload-Metadata"]).toContain(
      `expiry ${Buffer.from("2026-12-11T12:30:00Z").toString("base64")}`
    );
  });

  it("rejects tus uploads without a size", async () => {
    const provider = makeProvider(vi.fn() as unknown as typeof fetch);
    await expectProviderError(
      provider.createDirectUpload({ ...uploadInput, method: "TUS" }),
      "BAD_REQUEST",
      false
    );
  });

  it("rejects a tus response without a valid media id", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(null, {
        status: 201,
        headers: { Location: "https://upload.videodelivery.net/tus/abc" }
      })
    );
    const provider = makeProvider(fetchMock as unknown as typeof fetch);
    await expectProviderError(
      provider.createDirectUpload({ ...uploadInput, method: "TUS", uploadLengthBytes: 10 }),
      "INVALID_RESPONSE",
      true
    );
  });

  it.each([
    [401, "AUTHENTICATION_FAILED", false],
    [403, "AUTHENTICATION_FAILED", false],
    [400, "BAD_REQUEST", false],
    [429, "RATE_LIMITED", true],
    [502, "PROVIDER_ERROR", true]
  ])("classifies HTTP %i as %s", async (status, code, retryable) => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        jsonResponse(status, { success: false, errors: [{ code: 10000, message: "secret" }] })
      );
    const provider = makeProvider(fetchMock as unknown as typeof fetch);
    await expectProviderError(provider.createDirectUpload(uploadInput), code, retryable);
  });

  it("rejects malformed success responses", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse(200, { success: true, result: { uid: "not-a-uid" } }));
    const provider = makeProvider(fetchMock as unknown as typeof fetch);
    await expectProviderError(provider.createDirectUpload(uploadInput), "INVALID_RESPONSE", true);
  });

  it("rejects non-JSON responses", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("<html>", { status: 200 }));
    const provider = makeProvider(fetchMock as unknown as typeof fetch);
    await expectProviderError(provider.createDirectUpload(uploadInput), "INVALID_RESPONSE", true);
  });

  it("maps timeouts and network failures", async () => {
    const abort = Object.assign(new Error("aborted"), { name: "AbortError" });
    const timeoutProvider = makeProvider(
      vi.fn().mockRejectedValue(abort) as unknown as typeof fetch
    );
    await expectProviderError(timeoutProvider.createDirectUpload(uploadInput), "TIMEOUT", true);

    const networkProvider = makeProvider(
      vi.fn().mockRejectedValue(new TypeError("fetch failed")) as unknown as typeof fetch
    );
    await expectProviderError(
      networkProvider.createDirectUpload(uploadInput),
      "NETWORK_ERROR",
      true
    );
  });

  it("aborts requests that exceed the configured timeout", async () => {
    const fetchMock = vi.fn(
      (_url: string, init: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener("abort", () =>
            reject(Object.assign(new Error("aborted"), { name: "AbortError" }))
          );
        })
    );
    const provider = makeProvider(fetchMock as unknown as typeof fetch, { timeoutMs: 1000 });
    vi.useFakeTimers();
    try {
      const pending = provider.createDirectUpload(uploadInput);
      vi.advanceTimersByTime(1000);
      await expectProviderError(pending, "TIMEOUT", true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("rejects out-of-range durations before calling Cloudflare", async () => {
    const fetchMock = vi.fn();
    const provider = makeProvider(fetchMock as unknown as typeof fetch);
    await expectProviderError(
      provider.createDirectUpload({ ...uploadInput, maxDurationSeconds: 40_000 }),
      "BAD_REQUEST",
      false
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("CloudflareStreamProvider video management", () => {
  it("returns normalised video details", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(200, {
        success: true,
        result: {
          uid: UID,
          readyToStream: true,
          status: { state: "ready" },
          duration: 125.6,
          thumbnail: "https://example.com/thumb.jpg",
          requireSignedURLs: true,
          allowedOrigins: ["rayatva.com"]
        }
      })
    );
    const provider = makeProvider(fetchMock as unknown as typeof fetch);

    await expect(provider.getVideo(UID)).resolves.toEqual({
      providerVideoId: UID,
      state: "ready",
      rawState: "ready",
      readyToStream: true,
      durationSeconds: 126,
      thumbnailUrl: "https://example.com/thumb.jpg",
      requireSignedUrls: true,
      allowedOrigins: ["rayatva.com"],
      playbackProtected: true,
      errorCode: null
    });
  });

  it("reports playback as unprotected when a configured origin is missing", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(200, {
        success: true,
        result: {
          uid: UID,
          readyToStream: true,
          status: { state: "ready" },
          requireSignedURLs: true,
          allowedOrigins: []
        }
      })
    );
    const details = await makeProvider(fetchMock as unknown as typeof fetch).getVideo(UID);
    expect(details?.playbackProtected).toBe(false);
  });

  it("returns null for unknown videos", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(404, { success: false }));
    await expect(makeProvider(fetchMock as unknown as typeof fetch).getVideo(UID)).resolves.toBe(
      null
    );
  });

  it("rejects invalid video ids without calling Cloudflare", async () => {
    const fetchMock = vi.fn();
    const provider = makeProvider(fetchMock as unknown as typeof fetch);
    await expectProviderError(provider.getVideo("../keys"), "BAD_REQUEST", false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("treats deleting an already-deleted video as success", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 404 }));
    await expect(
      makeProvider(fetchMock as unknown as typeof fetch).deleteVideo(UID)
    ).resolves.toBeUndefined();
    expect((fetchMock.mock.calls[0] as [string, RequestInit])[1].method).toBe("DELETE");
  });

  it("surfaces delete failures", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 500 }));
    await expectProviderError(
      makeProvider(fetchMock as unknown as typeof fetch).deleteVideo(UID),
      "PROVIDER_ERROR",
      true
    );
  });
});

describe("mapCloudflareVideo", () => {
  it.each([
    ["pendingupload", false, "pending_upload"],
    ["downloading", false, "processing"],
    ["queued", false, "processing"],
    ["inprogress", false, "processing"],
    ["ready", true, "ready"],
    ["ready", false, "processing"],
    ["error", false, "error"],
    ["live-inprogress", false, "unknown"]
  ])("maps %s (readyToStream=%s) to %s", (state, readyToStream, expected) => {
    expect(mapCloudflareVideo({ uid: UID, readyToStream, status: { state } }).state).toBe(expected);
  });

  it("reads either error reason spelling", () => {
    expect(
      mapCloudflareVideo({ uid: UID, status: { state: "error", errReasonCode: "ERR_NON_VIDEO" } })
        .errorCode
    ).toBe("ERR_NON_VIDEO");
  });
});

describe("CloudflareStreamProvider.createPlaybackAuthorization", () => {
  it("signs an RS256 token for the video with the configured key id", () => {
    const provider = makeProvider(vi.fn() as unknown as typeof fetch);
    const now = Math.floor(Date.now() / 1000);

    const auth = provider.createPlaybackAuthorization(UID, 600);
    const [header, payload, signature] = auth.token.split(".");

    expect(JSON.parse(Buffer.from(header, "base64url").toString())).toMatchObject({
      alg: "RS256",
      kid: "key-1"
    });
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString());
    expect(claims.sub).toBe(UID);
    expect(claims.kid).toBe("key-1");
    expect(claims.exp).toBeGreaterThanOrEqual(now + 600);
    expect(claims.exp).toBeLessThanOrEqual(now + 601);
    expect(
      verify(
        "RSA-SHA256",
        Buffer.from(`${header}.${payload}`),
        publicKey,
        Buffer.from(signature, "base64url")
      )
    ).toBe(true);
    expect(auth.hlsUrl).toBe(
      `https://customer-abc123.cloudflarestream.com/${auth.token}/manifest/video.m3u8`
    );
    expect(auth.iframeUrl).toBe(
      `https://customer-abc123.cloudflarestream.com/${auth.token}/iframe`
    );
  });

  it("accepts a raw PEM signing key", () => {
    const provider = makeProvider(vi.fn() as unknown as typeof fetch, { signingKey: pem });
    expect(provider.createPlaybackAuthorization(UID, 60).token.split(".")).toHaveLength(3);
  });

  it("refuses lifetimes above Cloudflare's 24 hour limit", () => {
    const provider = makeProvider(vi.fn() as unknown as typeof fetch);
    expect(() => provider.createPlaybackAuthorization(UID, 86_401)).toThrow(VideoProviderError);
  });

  it("reports missing or invalid signing keys as not configured", () => {
    const missing = makeProvider(vi.fn() as unknown as typeof fetch, { signingKey: undefined });
    expect(() => missing.createPlaybackAuthorization(UID, 60)).toThrow(/NOT_CONFIGURED/);

    const invalid = makeProvider(vi.fn() as unknown as typeof fetch, {
      signingKey: "bm90LWEta2V5"
    });
    expect(() => invalid.createPlaybackAuthorization(UID, 60)).toThrow(/NOT_CONFIGURED/);
  });

  it("requires core configuration", () => {
    expect(() => makeProvider(vi.fn() as unknown as typeof fetch, { apiToken: "" })).toThrow(
      VideoProviderError
    );
  });
});

describe("CloudflareStreamProvider.requireSignedPlayback", () => {
  it("updates the video to require signed URLs and allowed origins", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        jsonResponse(200, { success: true, result: { uid: UID, requireSignedURLs: true } })
      );
    await makeProvider(fetchMock as unknown as typeof fetch).requireSignedPlayback(UID);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`https://api.cloudflare.com/client/v4/accounts/account-1/stream/${UID}`);
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({
      uid: UID,
      requireSignedURLs: true,
      allowedOrigins: ["rayatva.com"]
    });
  });

  it("fails when Cloudflare does not confirm the protection", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        jsonResponse(200, { success: true, result: { uid: UID, requireSignedURLs: false } })
      );
    await expectProviderError(
      makeProvider(fetchMock as unknown as typeof fetch).requireSignedPlayback(UID),
      "INVALID_RESPONSE",
      true
    );
  });
});
