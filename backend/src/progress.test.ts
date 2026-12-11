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

import app from "./app.js";
import { getPrismaClient } from "./database/prisma.js";
import { evaluateProgress } from "./services/learning/progress.service.js";
import { student, tokenFor } from "./test-support/auth.js";

const lesson = {
  id: "lesson1",
  type: "VIDEO",
  status: "PUBLISHED",
  durationSeconds: 600,
  module: { course: { id: "course1", status: "PUBLISHED" } },
  activeVideoAsset: { providerVideoId: "x", status: "READY" }
};

const db = {
  lesson: { findUnique: vi.fn() },
  enrollment: { findUnique: vi.fn() },
  lessonProgress: { findUnique: vi.fn(), upsert: vi.fn() }
};

beforeEach(() => {
  Object.values(db).forEach((model) => Object.values(model).forEach((fn) => fn.mockReset()));
  db.lesson.findUnique.mockResolvedValue(lesson);
  db.enrollment.findUnique.mockResolvedValue({ status: "ACTIVE", expiresAt: null });
  db.lessonProgress.findUnique.mockResolvedValue(null);
  db.lessonProgress.upsert.mockImplementation(async ({ create }) => ({
    positionSeconds: create.positionSeconds,
    completed: create.completed,
    completedAt: create.completedAt,
    lastWatchedAt: create.lastWatchedAt
  }));
  vi.mocked(getPrismaClient).mockReturnValue(db as never);
});

function report(body: unknown, token: string | null = tokenFor(student), lessonId = "lesson1") {
  const req = request(app).patch(`/api/v1/me/lessons/${lessonId}/progress`);
  if (token) req.set("Authorization", token);
  return req.send(body as object);
}

describe("evaluateProgress", () => {
  const video = { type: "VIDEO", durationSeconds: 600 };

  it("clamps small overshoots to the duration", () => {
    expect(evaluateProgress(video, { positionSeconds: 603 })).toEqual({
      positionSeconds: 600,
      completes: false
    });
  });

  it("rejects positions beyond the duration", () => {
    expect(() => evaluateProgress(video, { positionSeconds: 700 })).toThrow(/exceeds/);
  });

  it("requires 90% watched before completing a video", () => {
    expect(() => evaluateProgress(video, { positionSeconds: 100, completed: true })).toThrow(
      /not been watched/
    );
    expect(evaluateProgress(video, { positionSeconds: 540, completed: true }).completes).toBe(true);
  });

  it("refuses video completion while the duration is unknown", () => {
    expect(() =>
      evaluateProgress(
        { type: "VIDEO", durationSeconds: null },
        { positionSeconds: 0, completed: true }
      )
    ).toThrow(/duration is known/);
  });

  it("allows completing non-video lessons directly", () => {
    expect(
      evaluateProgress(
        { type: "RESOURCE", durationSeconds: null },
        { positionSeconds: 0, completed: true }
      ).completes
    ).toBe(true);
  });
});

describe("PATCH /api/v1/me/lessons/:lessonId/progress", () => {
  it("requires authentication", async () => {
    expect((await report({ positionSeconds: 10 }, null)).status).toBe(401);
    expect(db.lessonProgress.upsert).not.toHaveBeenCalled();
  });

  it("stores the caller's own progress, keyed by user and lesson", async () => {
    const response = await report({ positionSeconds: 42.7 });

    expect(response.status).toBe(200);
    expect(response.body.data.positionSeconds).toBe(42);
    const upsert = db.lessonProgress.upsert.mock.calls[0][0];
    expect(upsert.where).toEqual({ userId_lessonId: { userId: "student1", lessonId: "lesson1" } });
    expect(upsert.create.userId).toBe("student1");
  });

  it("ignores user ids supplied by the client", async () => {
    const response = await report({ positionSeconds: 10, userId: "someone-else" });
    expect(response.status).toBe(400);
    expect(db.lessonProgress.upsert).not.toHaveBeenCalled();
  });

  it.each([
    ["negative position", { positionSeconds: -1 }],
    ["non-numeric position", { positionSeconds: "10" }],
    ["missing position", { completed: true }],
    ["absurd position", { positionSeconds: 1e9 }]
  ])("rejects %s", async (_label, body) => {
    expect((await report(body)).status).toBe(400);
  });

  it("rejects positions beyond the lesson duration", async () => {
    expect((await report({ positionSeconds: 900 })).status).toBe(400);
  });

  it("requires an active enrolment", async () => {
    db.enrollment.findUnique.mockResolvedValue({ status: "CANCELLED", expiresAt: null });
    expect((await report({ positionSeconds: 10 })).status).toBe(403);
    expect(db.lessonProgress.upsert).not.toHaveBeenCalled();
  });

  it("hides unpublished lessons", async () => {
    db.lesson.findUnique.mockResolvedValue({ ...lesson, status: "DRAFT" });
    expect((await report({ positionSeconds: 10 })).status).toBe(404);
  });

  it("records completion once and keeps it sticky", async () => {
    await report({ positionSeconds: 590, completed: true });
    const first = db.lessonProgress.upsert.mock.calls[0][0];
    expect(first.create.completed).toBe(true);
    expect(first.update.completed).toBe(true);
    expect(first.update.completedAt).toBeInstanceOf(Date);

    db.lessonProgress.findUnique.mockResolvedValue({ completed: true });
    await report({ positionSeconds: 595, completed: true });
    const repeat = db.lessonProgress.upsert.mock.calls[1][0];
    expect(repeat.update).not.toHaveProperty("completedAt");

    await report({ positionSeconds: 30 });
    const rewatch = db.lessonProgress.upsert.mock.calls[2][0];
    expect(rewatch.update).not.toHaveProperty("completed");
    expect(rewatch.update.positionSeconds).toBe(30);
  });

  it("rejects premature completion", async () => {
    expect((await report({ positionSeconds: 60, completed: true })).status).toBe(400);
  });
});
