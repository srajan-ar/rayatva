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
import { admin, student, tokenFor } from "./test-support/auth.js";

type Mocked = ReturnType<typeof vi.fn>;
let db: Record<string, Record<string, Mocked>>;

beforeEach(() => {
  db = {
    course: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn()
    },
    courseModule: { findUnique: vi.fn(), aggregate: vi.fn(), create: vi.fn() },
    lesson: { findUnique: vi.fn(), aggregate: vi.fn(), create: vi.fn(), update: vi.fn() },
    user: { findFirst: vi.fn() },
    enrollment: { findMany: vi.fn(), findUnique: vi.fn(), upsert: vi.fn(), update: vi.fn() }
  };
  vi.mocked(getPrismaClient).mockReturnValue(db as never);
});

describe("public course catalogue", () => {
  it("lists only published courses with public fields", async () => {
    db.course.findMany.mockResolvedValue([
      {
        id: "course1",
        slug: "video-editing",
        title: "Video Editing",
        shortDescription: null,
        thumbnailUrl: null,
        priceAmount: null,
        currency: null,
        publishedAt: new Date("2026-12-01T00:00:00Z"),
        modules: [{ lessons: [{ durationSeconds: 120 }, { durationSeconds: null }] }]
      }
    ]);

    const response = await request(app).get("/api/v1/courses");

    expect(response.status).toBe(200);
    expect(db.course.findMany.mock.calls[0][0].where).toEqual({ status: "PUBLISHED" });
    expect(response.body.data[0]).toEqual({
      id: "course1",
      slug: "video-editing",
      title: "Video Editing",
      shortDescription: null,
      thumbnailUrl: null,
      publishedAt: "2026-12-01T00:00:00.000Z",
      price: null,
      lessonCount: 2,
      totalDurationSeconds: 120
    });
  });

  it("returns course details by slug with published lessons only", async () => {
    db.course.findFirst.mockResolvedValue({
      id: "course1",
      slug: "video-editing",
      title: "Video Editing",
      priceAmount: 49900,
      currency: "INR",
      modules: []
    });

    const response = await request(app).get("/api/v1/courses/Video-Editing");

    expect(response.status).toBe(200);
    expect(response.body.data.price).toEqual({ amount: 49900, currency: "INR" });
    const query = db.course.findFirst.mock.calls[0][0];
    expect(query.where).toEqual({ slug: "video-editing", status: "PUBLISHED" });
    expect(query.select.modules.select.lessons.where).toEqual({ status: "PUBLISHED" });
    expect(JSON.stringify(query.select)).not.toContain("providerVideoId");
  });

  it("returns 404 for missing or unpublished courses", async () => {
    db.course.findFirst.mockResolvedValue(null);
    expect((await request(app).get("/api/v1/courses/unknown")).status).toBe(404);
  });

  it("rejects invalid slugs", async () => {
    expect((await request(app).get("/api/v1/courses/bad%20slug")).status).toBe(400);
  });

  it("returns 503 when the database is unavailable", async () => {
    db.course.findMany.mockRejectedValue(Object.assign(new Error("down"), { code: "P1001" }));
    const response = await request(app).get("/api/v1/courses");
    expect(response.status).toBe(503);
    expect(response.body.message).not.toContain("down");
  });
});

describe("admin course management", () => {
  const validCourse = { slug: "video-editing", title: "Video Editing" };

  it("rejects anonymous and student requests", async () => {
    expect((await request(app).post("/api/v1/admin/courses").send(validCourse)).status).toBe(401);
    const asStudent = await request(app)
      .post("/api/v1/admin/courses")
      .set("Authorization", tokenFor(student))
      .send(validCourse);
    expect(asStudent.status).toBe(403);
    expect(db.course.create).not.toHaveBeenCalled();
  });

  it("creates draft courses with pricing left pending", async () => {
    db.course.create.mockImplementation(async ({ data }) => ({ id: "course1", ...data }));
    const response = await request(app)
      .post("/api/v1/admin/courses")
      .set("Authorization", tokenFor(admin))
      .send(validCourse);

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      status: "DRAFT",
      priceAmount: null,
      currency: null
    });
  });

  it.each([
    ["price without currency", { ...validCourse, priceAmount: 100 }],
    ["currency without price", { ...validCourse, currency: "INR" }],
    ["invalid slug", { ...validCourse, slug: "Bad Slug!" }],
    ["negative price", { ...validCourse, priceAmount: -1, currency: "INR" }],
    ["non-https thumbnail", { ...validCourse, thumbnailUrl: "http://example.com/a.jpg" }],
    ["client-set status", { ...validCourse, status: "PUBLISHED" }]
  ])("rejects %s", async (_label, body) => {
    const response = await request(app)
      .post("/api/v1/admin/courses")
      .set("Authorization", tokenFor(admin))
      .send(body);
    expect(response.status).toBe(400);
  });

  it("maps duplicate slugs to 409", async () => {
    db.course.create.mockRejectedValue(Object.assign(new Error("unique"), { code: "P2002" }));
    const response = await request(app)
      .post("/api/v1/admin/courses")
      .set("Authorization", tokenFor(admin))
      .send(validCourse);
    expect(response.status).toBe(409);
  });

  it("sets publishedAt when a course is first published", async () => {
    db.course.findUnique.mockResolvedValue({ publishedAt: null });
    db.course.update.mockImplementation(async ({ data }) => ({ id: "course1", ...data }));
    const response = await request(app)
      .patch("/api/v1/admin/courses/course1")
      .set("Authorization", tokenFor(admin))
      .send({ status: "PUBLISHED" });

    expect(response.status).toBe(200);
    expect(db.course.update.mock.calls[0][0].data.publishedAt).toBeInstanceOf(Date);
  });

  it("appends modules at the next position", async () => {
    db.course.findUnique.mockResolvedValue({ id: "course1" });
    db.courseModule.aggregate.mockResolvedValue({ _max: { position: 2 } });
    db.courseModule.create.mockImplementation(async ({ data }) => ({ id: "module1", ...data }));
    const response = await request(app)
      .post("/api/v1/admin/courses/course1/modules")
      .set("Authorization", tokenFor(admin))
      .send({ title: "CapCut" });
    expect(response.status).toBe(201);
    expect(response.body.data.position).toBe(3);
  });

  it("creates lessons as drafts", async () => {
    db.courseModule.findUnique.mockResolvedValue({ id: "module1" });
    db.lesson.aggregate.mockResolvedValue({ _max: { position: null } });
    db.lesson.create.mockImplementation(async ({ data }) => ({ id: "lesson1", ...data }));
    const response = await request(app)
      .post("/api/v1/admin/modules/module1/lessons")
      .set("Authorization", tokenFor(admin))
      .send({ title: "Introduction" });
    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({ position: 0, status: "DRAFT", type: "VIDEO" });
  });

  it("refuses to publish a video lesson before its video is ready", async () => {
    db.lesson.findUnique.mockResolvedValue({
      type: "VIDEO",
      activeVideoAsset: { status: "PROCESSING" }
    });
    const response = await request(app)
      .patch("/api/v1/admin/lessons/lesson1")
      .set("Authorization", tokenFor(admin))
      .send({ status: "PUBLISHED" });
    expect(response.status).toBe(409);
    expect(db.lesson.update).not.toHaveBeenCalled();
  });

  it("grants an enrolment to an existing user by email", async () => {
    db.course.findUnique.mockResolvedValue({ id: "course1" });
    db.user.findFirst.mockResolvedValue({ id: "student1" });
    db.enrollment.upsert.mockResolvedValue({ id: "enr1", status: "ACTIVE", source: "ADMIN_GRANT" });

    const response = await request(app)
      .post("/api/v1/admin/courses/course1/enrollments")
      .set("Authorization", tokenFor(admin))
      .send({ email: "Student@Example.com" });

    expect(response.status).toBe(201);
    const upsert = db.enrollment.upsert.mock.calls[0][0];
    expect(upsert.create).toMatchObject({ status: "ACTIVE", source: "ADMIN_GRANT" });
    expect(db.user.findFirst.mock.calls[0][0].where.email.equals).toBe("student@example.com");
  });

  it("refuses grants for unknown users and past expiry dates", async () => {
    db.course.findUnique.mockResolvedValue({ id: "course1" });
    db.user.findFirst.mockResolvedValue(null);
    const unknown = await request(app)
      .post("/api/v1/admin/courses/course1/enrollments")
      .set("Authorization", tokenFor(admin))
      .send({ email: "nobody@example.com" });
    expect(unknown.status).toBe(404);

    db.user.findFirst.mockResolvedValue({ id: "student1" });
    const past = await request(app)
      .post("/api/v1/admin/courses/course1/enrollments")
      .set("Authorization", tokenFor(admin))
      .send({ email: "student@example.com", expiresAt: "2020-01-01T00:00:00Z" });
    expect(past.status).toBe(400);
    expect(db.enrollment.upsert).not.toHaveBeenCalled();
  });

  it("students cannot grant themselves access", async () => {
    const response = await request(app)
      .post("/api/v1/admin/courses/course1/enrollments")
      .set("Authorization", tokenFor(student))
      .send({ email: "student@example.com" });
    expect(response.status).toBe(403);
    expect(db.enrollment.upsert).not.toHaveBeenCalled();
  });
});

describe("student courses", () => {
  const course = {
    id: "course1",
    slug: "video-editing",
    title: "Video Editing",
    priceAmount: null,
    currency: null,
    status: "PUBLISHED",
    modules: [
      {
        id: "module1",
        title: "CapCut",
        position: 0,
        lessons: [
          {
            id: "lesson1",
            title: "Intro",
            position: 0,
            type: "VIDEO",
            durationSeconds: 100,
            activeVideoAsset: { status: "READY" },
            progress: [{ positionSeconds: 40, completed: false }]
          }
        ]
      }
    ]
  };

  it("requires authentication", async () => {
    expect((await request(app).get("/api/v1/me/courses")).status).toBe(401);
  });

  it("lists only currently active enrolments for the caller", async () => {
    db.enrollment.findMany.mockResolvedValue([
      {
        status: "ACTIVE",
        expiresAt: null,
        enrolledAt: new Date(),
        course: {
          id: "course1",
          modules: [
            {
              lessons: [
                { id: "l1", progress: [{ id: "p" }] },
                { id: "l2", progress: [] }
              ]
            }
          ]
        }
      },
      {
        status: "ACTIVE",
        expiresAt: new Date(Date.now() - 1000),
        enrolledAt: new Date(),
        course: { id: "course2", modules: [] }
      }
    ]);

    const response = await request(app)
      .get("/api/v1/me/courses")
      .set("Authorization", tokenFor(student));

    expect(response.status).toBe(200);
    expect(db.enrollment.findMany.mock.calls[0][0].where.userId).toBe("student1");
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0]).toMatchObject({
      id: "course1",
      lessonCount: 2,
      completedLessonCount: 1
    });
  });

  it("returns the outline with the caller's progress when enrolled", async () => {
    db.course.findUnique.mockResolvedValue(course);
    db.enrollment.findUnique.mockResolvedValue({ status: "ACTIVE", expiresAt: null });

    const response = await request(app)
      .get("/api/v1/me/courses/course1")
      .set("Authorization", tokenFor(student));

    expect(response.status).toBe(200);
    expect(response.body.data.modules[0].lessons[0]).toEqual({
      id: "lesson1",
      title: "Intro",
      position: 0,
      type: "VIDEO",
      durationSeconds: 100,
      videoReady: true,
      progress: { positionSeconds: 40, completed: false }
    });
  });

  it("refuses the outline without an active enrolment", async () => {
    db.course.findUnique.mockResolvedValue(course);
    db.enrollment.findUnique.mockResolvedValue({ status: "CANCELLED", expiresAt: null });
    const response = await request(app)
      .get("/api/v1/me/courses/course1")
      .set("Authorization", tokenFor(student));
    expect(response.status).toBe(403);
  });

  it("hides unpublished courses from students", async () => {
    db.course.findUnique.mockResolvedValue({ ...course, status: "DRAFT" });
    const response = await request(app)
      .get("/api/v1/me/courses/course1")
      .set("Authorization", tokenFor(student));
    expect(response.status).toBe(404);
  });
});

describe("profile and admin course list", () => {
  it("returns the caller's own profile including role", async () => {
    (db as Record<string, Record<string, Mocked>>).user.findUnique = vi.fn().mockResolvedValue({
      id: "student1",
      email: "s@example.com",
      displayName: null,
      role: "STUDENT"
    });
    const response = await request(app).get("/api/v1/me").set("Authorization", tokenFor(student));
    expect(response.status).toBe(200);
    expect(response.body.data.role).toBe("STUDENT");
    expect(db.user.findUnique.mock.calls[0][0].where).toEqual({ id: "student1" });
  });

  it("lists all courses, including drafts, for administrators only", async () => {
    db.course.findMany.mockResolvedValue([
      {
        id: "c1",
        slug: "video-editing",
        title: "Video Editing",
        status: "DRAFT",
        priceAmount: null,
        currency: null,
        publishedAt: null,
        updatedAt: new Date(),
        _count: { modules: 2, enrollments: 0 }
      }
    ]);
    const asStudent = await request(app)
      .get("/api/v1/admin/courses")
      .set("Authorization", tokenFor(student));
    expect(asStudent.status).toBe(403);

    const response = await request(app)
      .get("/api/v1/admin/courses")
      .set("Authorization", tokenFor(admin));
    expect(response.status).toBe(200);
    expect(response.body.data[0]).toMatchObject({ status: "DRAFT", moduleCount: 2, price: null });
    expect(db.course.findMany.mock.calls[0][0].where).toBeUndefined();
  });
});
