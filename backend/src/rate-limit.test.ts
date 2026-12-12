import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./config/env.js", async (importOriginal) => {
  const original = await importOriginal<typeof import("./config/env.js")>();
  return {
    ...original,
    env: {
      ...original.env,
      API_RATE_LIMIT_MAX: 2,
      PLAYBACK_RATE_LIMIT_MAX: 2,
      PROGRESS_RATE_LIMIT_MAX: 3,
      UPLOAD_RATE_LIMIT_MAX: 1,
      AUTHENTICATED_RATE_LIMIT_MAX: 1000
    }
  };
});
vi.mock("./services/auth/supabase-token.verifier.js", async () => {
  const { testVerifier } = await import("./test-support/auth.js");
  return { getAccessTokenVerifier: vi.fn(() => testVerifier) };
});
vi.mock("./services/auth/user.service.js", async () => {
  const { resolveTestUser } = await import("./test-support/auth.js");
  return { resolveUser: vi.fn(resolveTestUser) };
});
vi.mock("./services/learning/playback.service.js", () => ({
  authorizeLessonPlayback: vi.fn(async () => ({ lessonId: "lesson1" }))
}));
vi.mock("./services/learning/progress.service.js", () => ({
  recordLessonProgress: vi.fn(async () => ({ positionSeconds: 1, completed: false }))
}));
vi.mock("./services/video/video.service.js", () => ({
  createLessonVideoUpload: vi.fn(async () => ({ videoAssetId: "a1" })),
  getVideoAssetForAdmin: vi.fn(),
  syncVideoAsset: vi.fn(),
  deleteVideoAsset: vi.fn()
}));
vi.mock("./services/learning/course.service.js", () => ({
  listPublishedCourses: vi.fn(async () => [])
}));

import app from "./app.js";
import { admin, tokenFor } from "./test-support/auth.js";

const studentA = { id: "studentA", authUserId: "a", role: "STUDENT" as const };
const studentB = { id: "studentB", authUserId: "b", role: "STUDENT" as const };

describe("rate limits", () => {
  beforeEach(() => vi.clearAllMocks());

  it("limits playback per user, not per IP", async () => {
    const play = (user: typeof studentA) =>
      request(app).get("/api/v1/me/lessons/lesson1/playback").set("Authorization", tokenFor(user));

    expect((await play(studentA)).status).toBe(200);
    expect((await play(studentA)).status).toBe(200);
    const limited = await play(studentA);
    expect(limited.status).toBe(429);
    expect(limited.body.code).toBe("PLAYBACK_RATE_LIMITED");
    // Another student on the same IP is unaffected.
    expect((await play(studentB)).status).toBe(200);
  });

  it("limits progress reports per user", async () => {
    const report = () =>
      request(app)
        .patch("/api/v1/me/lessons/lesson1/progress")
        .set("Authorization", tokenFor(studentB))
        .send({ positionSeconds: 1 });
    for (let i = 0; i < 3; i += 1) expect((await report()).status).toBe(200);
    expect((await report()).status).toBe(429);
  });

  it("limits upload sessions per administrator", async () => {
    const upload = () =>
      request(app)
        .post("/api/v1/admin/lessons/lesson1/video-upload")
        .set("Authorization", tokenFor(admin))
        .send({ method: "TUS", uploadLengthBytes: 10, contentType: "video/mp4" });
    expect((await upload()).status).toBe(201);
    const limited = await upload();
    expect(limited.status).toBe(429);
    expect(limited.body.code).toBe("UPLOAD_RATE_LIMITED");
  });

  it("keeps the general limiter on public routes but not on authenticated groups", async () => {
    expect((await request(app).get("/api/v1/courses")).status).toBe(200);
    expect((await request(app).get("/api/v1/courses")).status).toBe(200);
    expect((await request(app).get("/api/v1/courses")).status).toBe(429);
    // Authenticated routes still work: they are governed by their own limiters.
    const me = await request(app)
      .get("/api/v1/me/lessons/lesson1/playback")
      .set("Authorization", tokenFor({ id: "studentC", authUserId: "c", role: "STUDENT" }));
    expect(me.status).toBe(200);
  });
});
