import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./services/auth/supabase-token.verifier.js", async () => {
  const { testVerifier } = await import("./test-support/auth.js");
  return { getAccessTokenVerifier: vi.fn(() => testVerifier) };
});
vi.mock("./services/auth/user.service.js", async () => {
  const { resolveTestUser } = await import("./test-support/auth.js");
  return { resolveUser: vi.fn(resolveTestUser) };
});
vi.mock("./services/video/video.service.js", () => ({
  createLessonVideoUpload: vi.fn(),
  getVideoAssetForAdmin: vi.fn(),
  syncVideoAsset: vi.fn(),
  deleteVideoAsset: vi.fn()
}));

import app from "./app.js";
import { HttpError } from "./errors/http-error.js";
import { getAccessTokenVerifier } from "./services/auth/supabase-token.verifier.js";
import {
  createLessonVideoUpload,
  deleteVideoAsset,
  getVideoAssetForAdmin,
  syncVideoAsset
} from "./services/video/video.service.js";
import { admin, student, tokenFor } from "./test-support/auth.js";

const uploadBody = {
  method: "TUS",
  uploadLengthBytes: 50_000_000,
  contentType: "video/mp4",
  fileName: "lesson-1.mp4"
};

describe("admin video API", () => {
  beforeEach(() => {
    vi.mocked(createLessonVideoUpload).mockReset();
    vi.mocked(deleteVideoAsset).mockReset();
    vi.mocked(getVideoAssetForAdmin).mockReset();
    vi.mocked(syncVideoAsset).mockReset();
  });

  it("rejects anonymous upload requests", async () => {
    const response = await request(app)
      .post("/api/v1/admin/lessons/lesson1/video-upload")
      .send(uploadBody);
    expect(response.status).toBe(401);
    expect(createLessonVideoUpload).not.toHaveBeenCalled();
  });

  it("rejects students", async () => {
    const response = await request(app)
      .post("/api/v1/admin/lessons/lesson1/video-upload")
      .set("Authorization", tokenFor(student))
      .send(uploadBody);
    expect(response.status).toBe(403);
    expect(createLessonVideoUpload).not.toHaveBeenCalled();
  });

  it("fails closed when authentication is not configured", async () => {
    vi.mocked(getAccessTokenVerifier).mockReturnValueOnce(null);
    const response = await request(app)
      .post("/api/v1/admin/lessons/lesson1/video-upload")
      .set("Authorization", tokenFor(admin))
      .send(uploadBody);
    expect(response.status).toBe(503);
  });

  it.each([
    ["missing size", { ...uploadBody, uploadLengthBytes: undefined }],
    ["non-video content type", { ...uploadBody, contentType: "application/pdf" }],
    ["oversized file", { ...uploadBody, uploadLengthBytes: 31 * 1024 ** 3 }],
    ["path in file name", { ...uploadBody, fileName: "../../etc/passwd" }],
    ["unknown field", { ...uploadBody, requireSignedURLs: false }]
  ])("rejects an invalid upload request: %s", async (_label, body) => {
    const response = await request(app)
      .post("/api/v1/admin/lessons/lesson1/video-upload")
      .set("Authorization", tokenFor(admin))
      .send(body);
    expect(response.status).toBe(400);
    expect(createLessonVideoUpload).not.toHaveBeenCalled();
  });

  it("rejects invalid lesson ids", async () => {
    const response = await request(app)
      .post("/api/v1/admin/lessons/bad%20id/video-upload")
      .set("Authorization", tokenFor(admin))
      .send(uploadBody);
    expect(response.status).toBe(400);
  });

  it("creates an upload session for administrators", async () => {
    vi.mocked(createLessonVideoUpload).mockResolvedValue({
      videoAssetId: "asset1",
      method: "TUS",
      uploadUrl: "https://upload.videodelivery.net/tus/abc",
      expiresAt: new Date("2026-12-11T12:00:00Z"),
      maxDurationSeconds: 10800
    });

    const response = await request(app)
      .post("/api/v1/admin/lessons/lesson1/video-upload")
      .set("Authorization", tokenFor(admin))
      .send(uploadBody);

    expect(response.status).toBe(201);
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.body.data.uploadUrl).toBe("https://upload.videodelivery.net/tus/abc");
    expect(createLessonVideoUpload).toHaveBeenCalledWith({
      lessonId: "lesson1",
      adminUserId: "admin1",
      method: "TUS",
      uploadLengthBytes: 50_000_000,
      fileName: "lesson-1.mp4"
    });
  });

  it("passes service errors through the error handler", async () => {
    vi.mocked(createLessonVideoUpload).mockRejectedValue(new HttpError(404, "Lesson not found"));
    const response = await request(app)
      .post("/api/v1/admin/lessons/lesson1/video-upload")
      .set("Authorization", tokenFor(admin))
      .send(uploadBody);
    expect(response.status).toBe(404);
  });

  it("returns video details and syncs on request", async () => {
    vi.mocked(getVideoAssetForAdmin).mockResolvedValue({ id: "asset1" } as never);
    vi.mocked(syncVideoAsset).mockResolvedValue({ id: "asset1", status: "READY" } as never);

    const plain = await request(app)
      .get("/api/v1/admin/videos/asset1")
      .set("Authorization", tokenFor(admin));
    expect(plain.status).toBe(200);
    expect(syncVideoAsset).not.toHaveBeenCalled();

    const refreshed = await request(app)
      .get("/api/v1/admin/videos/asset1?refresh=true")
      .set("Authorization", tokenFor(admin));
    expect(refreshed.body.data.status).toBe("READY");
  });

  it("deletes videos", async () => {
    vi.mocked(deleteVideoAsset).mockResolvedValue(undefined);
    const response = await request(app)
      .delete("/api/v1/admin/videos/asset1")
      .set("Authorization", tokenFor(admin));
    expect(response.status).toBe(204);
    expect(deleteVideoAsset).toHaveBeenCalledWith("asset1");
  });
});
