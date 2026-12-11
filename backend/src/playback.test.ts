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
vi.mock("./database/prisma.js", async () => {
  const { HttpError } = await import("./errors/http-error.js");
  const getPrismaClient = vi.fn();
  return {
    getPrismaClient,
    requirePrismaClient: () => {
      const client = getPrismaClient();
      if (!client) throw new HttpError(503, "Service is temporarily unavailable");
      return client;
    }
  };
});
vi.mock("./services/video/video.provider.js", () => ({ requireVideoProvider: vi.fn() }));

import app from "./app.js";
import { getPrismaClient } from "./database/prisma.js";
import { isEnrollmentActive } from "./services/learning/entitlement.js";
import { requireVideoProvider } from "./services/video/video.provider.js";
import { VideoProviderError } from "./services/video/video.types.js";
import { admin, student, tokenFor } from "./test-support/auth.js";

const UID = "ea95132c15732412d22c1476fa83f27a";
const future = new Date(Date.now() + 86_400_000);
const past = new Date(Date.now() - 1000);

const publishedLesson = {
  id: "lesson1",
  type: "VIDEO",
  status: "PUBLISHED",
  module: { course: { id: "course1", status: "PUBLISHED" } },
  activeVideoAsset: { providerVideoId: UID, status: "READY" }
};

const provider = { createPlaybackAuthorization: vi.fn() };
const lessonFindUnique = vi.fn();
const enrollmentFindUnique = vi.fn();

function setup(lesson: unknown, enrollment: unknown) {
  lessonFindUnique.mockResolvedValue(lesson);
  enrollmentFindUnique.mockResolvedValue(enrollment);
}

function play(token?: string, lessonId = "lesson1") {
  const req = request(app).get(`/api/v1/me/lessons/${lessonId}/playback`);
  return token ? req.set("Authorization", token) : req;
}

beforeEach(() => {
  lessonFindUnique.mockReset();
  enrollmentFindUnique.mockReset();
  provider.createPlaybackAuthorization.mockReset();
  provider.createPlaybackAuthorization.mockReturnValue({
    token: "signed-token",
    expiresAt: new Date("2026-12-11T14:00:00Z"),
    hlsUrl: "https://customer-abc.cloudflarestream.com/signed-token/manifest/video.m3u8",
    dashUrl: "https://customer-abc.cloudflarestream.com/signed-token/manifest/video.mpd",
    iframeUrl: "https://customer-abc.cloudflarestream.com/signed-token/iframe",
    thumbnailUrl: "https://customer-abc.cloudflarestream.com/signed-token/thumbnails/thumbnail.jpg"
  });
  vi.mocked(requireVideoProvider).mockReturnValue(provider as never);
  vi.mocked(getPrismaClient).mockReturnValue({
    lesson: { findUnique: lessonFindUnique },
    enrollment: { findUnique: enrollmentFindUnique }
  } as never);
});

describe("isEnrollmentActive", () => {
  it.each([
    [null, false],
    [{ status: "ACTIVE", expiresAt: null }, true],
    [{ status: "ACTIVE", expiresAt: future }, true],
    [{ status: "ACTIVE", expiresAt: past }, false],
    [{ status: "PENDING", expiresAt: null }, false],
    [{ status: "CANCELLED", expiresAt: null }, false],
    [{ status: "EXPIRED", expiresAt: null }, false],
    [{ status: "REFUNDED", expiresAt: null }, false]
  ] as const)("%j -> %s", (enrollment, expected) => {
    expect(isEnrollmentActive(enrollment)).toBe(expected);
  });
});

describe("GET /api/v1/me/lessons/:lessonId/playback", () => {
  it("rejects anonymous visitors", async () => {
    const response = await play();
    expect(response.status).toBe(401);
    expect(lessonFindUnique).not.toHaveBeenCalled();
  });

  it("rejects authenticated users without an enrolment", async () => {
    setup(publishedLesson, null);
    const response = await play(tokenFor(student));
    expect(response.status).toBe(403);
    expect(provider.createPlaybackAuthorization).not.toHaveBeenCalled();
  });

  it.each([
    ["expired", { status: "ACTIVE", expiresAt: past }],
    ["expired status", { status: "EXPIRED", expiresAt: null }],
    ["cancelled", { status: "CANCELLED", expiresAt: null }],
    ["refunded", { status: "REFUNDED", expiresAt: null }],
    ["pending payment", { status: "PENDING", expiresAt: null }]
  ])("rejects %s enrolments", async (_label, enrollment) => {
    setup(publishedLesson, enrollment);
    const response = await play(tokenFor(student));
    expect(response.status).toBe(403);
    expect(provider.createPlaybackAuthorization).not.toHaveBeenCalled();
  });

  it("checks the enrolment for the lesson's own course (student enrolled elsewhere)", async () => {
    setup({ ...publishedLesson, module: { course: { id: "course2", status: "PUBLISHED" } } }, null);
    const response = await play(tokenFor(student));
    expect(response.status).toBe(403);
    expect(enrollmentFindUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId_courseId: { userId: "student1", courseId: "course2" } }
      })
    );
  });

  it.each([
    ["unpublished course", { module: { course: { id: "course1", status: "DRAFT" } } }],
    ["archived course", { module: { course: { id: "course1", status: "ARCHIVED" } } }],
    ["unpublished lesson", { status: "DRAFT" }]
  ])("hides lessons of an %s", async (_label, overrides) => {
    setup({ ...publishedLesson, ...overrides }, { status: "ACTIVE", expiresAt: null });
    const response = await play(tokenFor(student));
    expect(response.status).toBe(404);
  });

  it("returns 404 for unknown lessons", async () => {
    setup(null, null);
    expect((await play(tokenFor(student))).status).toBe(404);
  });

  it("refuses videos that are still processing", async () => {
    setup(
      { ...publishedLesson, activeVideoAsset: { providerVideoId: UID, status: "PROCESSING" } },
      { status: "ACTIVE", expiresAt: null }
    );
    const response = await play(tokenFor(student));
    expect(response.status).toBe(409);
    expect(provider.createPlaybackAuthorization).not.toHaveBeenCalled();
  });

  it("refuses lessons without a video", async () => {
    setup({ ...publishedLesson, activeVideoAsset: null }, { status: "ACTIVE", expiresAt: null });
    expect((await play(tokenFor(student))).status).toBe(409);
  });

  it("returns short-lived signed URLs for an enrolled student and a ready video", async () => {
    setup(publishedLesson, { status: "ACTIVE", expiresAt: future });
    const response = await play(tokenFor(student));

    expect(response.status).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store, private");
    expect(response.body.data).toEqual({
      lessonId: "lesson1",
      hlsUrl: "https://customer-abc.cloudflarestream.com/signed-token/manifest/video.m3u8",
      dashUrl: "https://customer-abc.cloudflarestream.com/signed-token/manifest/video.mpd",
      iframeUrl: "https://customer-abc.cloudflarestream.com/signed-token/iframe",
      thumbnailUrl:
        "https://customer-abc.cloudflarestream.com/signed-token/thumbnails/thumbnail.jpg",
      expiresAt: "2026-12-11T14:00:00.000Z"
    });
    expect(provider.createPlaybackAuthorization).toHaveBeenCalledWith(UID, 7200);
    // The raw provider video id is not exposed separately.
    expect(JSON.stringify(response.body)).not.toContain(`"${UID}"`);
  });

  it("lets administrators preview without an enrolment", async () => {
    setup({ ...publishedLesson, status: "DRAFT" }, null);
    const response = await play(tokenFor(admin));
    expect(response.status).toBe(200);
    expect(enrollmentFindUnique).not.toHaveBeenCalled();
  });

  it("ignores any user or course id supplied by the client", async () => {
    setup(publishedLesson, null);
    const response = await request(app)
      .get("/api/v1/me/lessons/lesson1/playback?userId=admin1&courseId=other")
      .set("Authorization", tokenFor(student))
      .set("X-User-Id", "admin1");
    expect(response.status).toBe(403);
    expect(enrollmentFindUnique.mock.calls[0][0].where.userId_courseId.userId).toBe("student1");
  });

  it("returns 503 when signing is not configured", async () => {
    setup(publishedLesson, { status: "ACTIVE", expiresAt: null });
    provider.createPlaybackAuthorization.mockImplementation(() => {
      throw new VideoProviderError("NOT_CONFIGURED", false);
    });
    expect((await play(tokenFor(student))).status).toBe(503);
  });

  it("rejects malformed lesson ids", async () => {
    expect((await play(tokenFor(student), "bad%20id")).status).toBe(400);
  });
});
