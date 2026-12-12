import { requirePrismaClient } from "../../database/prisma.js";
import { HttpError } from "../../errors/http-error.js";
import type {
  CreateCourseInput,
  CreateLessonInput,
  CreateModuleInput,
  GrantEnrollmentInput,
  UpdateCourseInput,
  UpdateLessonInput
} from "../../validation/course.validation.js";
import { runQuery } from "./db.js";

export interface CoursePrice {
  /** Minor currency units (e.g. paise). */
  amount: number;
  currency: string;
}

export function toPrice(priceAmount: number | null, currency: string | null): CoursePrice | null {
  return priceAmount !== null && currency ? { amount: priceAmount, currency } : null;
}

// ---------------------------------------------------------------------------
// Public catalogue: published courses and published lessons only. Never
// exposes video asset ids, provider ids or unpublished content.
// ---------------------------------------------------------------------------

export async function listPublishedCourses() {
  const prisma = requirePrismaClient();
  const courses = await runQuery(() =>
    prisma.course.findMany({
      where: { status: "PUBLISHED" },
      orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
      select: {
        id: true,
        slug: true,
        title: true,
        shortDescription: true,
        thumbnailUrl: true,
        priceAmount: true,
        currency: true,
        publishedAt: true,
        modules: {
          select: {
            lessons: { where: { status: "PUBLISHED" }, select: { durationSeconds: true } }
          }
        }
      }
    })
  );

  return courses.map(({ modules, priceAmount, currency, ...course }) => {
    const lessons = modules.flatMap((module) => module.lessons);
    return {
      ...course,
      price: toPrice(priceAmount, currency),
      lessonCount: lessons.length,
      totalDurationSeconds: lessons.reduce((sum, lesson) => sum + (lesson.durationSeconds ?? 0), 0)
    };
  });
}

export async function getPublishedCourseBySlug(slug: string) {
  const prisma = requirePrismaClient();
  const course = await runQuery(() =>
    prisma.course.findFirst({
      where: { slug, status: "PUBLISHED" },
      select: {
        id: true,
        slug: true,
        title: true,
        shortDescription: true,
        description: true,
        thumbnailUrl: true,
        priceAmount: true,
        currency: true,
        publishedAt: true,
        modules: {
          orderBy: [{ position: "asc" }, { createdAt: "asc" }],
          select: {
            id: true,
            title: true,
            description: true,
            position: true,
            lessons: {
              where: { status: "PUBLISHED" },
              orderBy: [{ position: "asc" }, { createdAt: "asc" }],
              select: { id: true, title: true, position: true, type: true, durationSeconds: true }
            }
          }
        }
      }
    })
  );
  if (!course) throw new HttpError(404, "Course not found");

  const { priceAmount, currency, ...rest } = course;
  return { ...rest, price: toPrice(priceAmount, currency) };
}

// ---------------------------------------------------------------------------
// Administration
// ---------------------------------------------------------------------------

export async function listCoursesForAdmin() {
  const prisma = requirePrismaClient();
  const courses = await runQuery(() =>
    prisma.course.findMany({
      orderBy: [{ updatedAt: "desc" }],
      select: {
        id: true,
        slug: true,
        title: true,
        status: true,
        priceAmount: true,
        currency: true,
        publishedAt: true,
        updatedAt: true,
        _count: { select: { modules: true, enrollments: true } }
      }
    })
  );
  return courses.map(({ priceAmount, currency, _count, ...course }) => ({
    ...course,
    price: toPrice(priceAmount, currency),
    moduleCount: _count.modules,
    enrollmentCount: _count.enrollments
  }));
}

export async function createCourse(input: CreateCourseInput) {
  const prisma = requirePrismaClient();
  return runQuery(
    () =>
      prisma.course.create({
        data: {
          slug: input.slug,
          title: input.title,
          shortDescription: input.shortDescription ?? null,
          description: input.description ?? null,
          thumbnailUrl: input.thumbnailUrl ?? null,
          priceAmount: input.priceAmount ?? null,
          currency: input.currency ?? null,
          status: "DRAFT"
        }
      }),
    { conflict: "A course with this slug already exists" }
  );
}

export async function updateCourse(courseId: string, input: UpdateCourseInput) {
  const prisma = requirePrismaClient();
  const existing = await runQuery(() =>
    prisma.course.findUnique({ where: { id: courseId }, select: { publishedAt: true } })
  );
  if (!existing) throw new HttpError(404, "Course not found");

  return runQuery(
    () =>
      prisma.course.update({
        where: { id: courseId },
        data: {
          ...input,
          ...(input.status === "PUBLISHED" && !existing.publishedAt
            ? { publishedAt: new Date() }
            : {})
        }
      }),
    { conflict: "A course with this slug already exists", notFound: "Course not found" }
  );
}

export async function getCourseForAdmin(courseId: string) {
  const prisma = requirePrismaClient();
  const course = await runQuery(() =>
    prisma.course.findUnique({
      where: { id: courseId },
      include: {
        modules: {
          orderBy: [{ position: "asc" }, { createdAt: "asc" }],
          include: {
            lessons: {
              orderBy: [{ position: "asc" }, { createdAt: "asc" }],
              include: {
                activeVideoAsset: { select: { id: true, status: true, durationSeconds: true } },
                videoAssets: {
                  orderBy: { createdAt: "desc" },
                  take: 5,
                  select: { id: true, status: true, errorCode: true, createdAt: true }
                }
              }
            }
          }
        },
        _count: { select: { enrollments: true } }
      }
    })
  );
  if (!course) throw new HttpError(404, "Course not found");
  return course;
}

async function nextPosition(current: { _max: { position: number | null } }) {
  return (current._max.position ?? -1) + 1;
}

export async function createModule(courseId: string, input: CreateModuleInput) {
  const prisma = requirePrismaClient();
  const course = await runQuery(() =>
    prisma.course.findUnique({ where: { id: courseId }, select: { id: true } })
  );
  if (!course) throw new HttpError(404, "Course not found");

  const position =
    input.position ??
    (await nextPosition(
      await runQuery(() =>
        prisma.courseModule.aggregate({ where: { courseId }, _max: { position: true } })
      )
    ));

  return runQuery(() =>
    prisma.courseModule.create({
      data: { courseId, title: input.title, description: input.description ?? null, position }
    })
  );
}

export async function createLesson(moduleId: string, input: CreateLessonInput) {
  const prisma = requirePrismaClient();
  const courseModule = await runQuery(() =>
    prisma.courseModule.findUnique({ where: { id: moduleId }, select: { id: true } })
  );
  if (!courseModule) throw new HttpError(404, "Module not found");

  const position =
    input.position ??
    (await nextPosition(
      await runQuery(() =>
        prisma.lesson.aggregate({ where: { moduleId }, _max: { position: true } })
      )
    ));

  return runQuery(() =>
    prisma.lesson.create({
      data: {
        moduleId,
        title: input.title,
        description: input.description ?? null,
        position,
        type: input.type,
        status: "DRAFT"
      }
    })
  );
}

export async function updateLesson(lessonId: string, input: UpdateLessonInput) {
  const prisma = requirePrismaClient();
  const lesson = await runQuery(() =>
    prisma.lesson.findUnique({
      where: { id: lessonId },
      select: { type: true, activeVideoAsset: { select: { status: true } } }
    })
  );
  if (!lesson) throw new HttpError(404, "Lesson not found");

  if (
    input.status === "PUBLISHED" &&
    lesson.type === "VIDEO" &&
    lesson.activeVideoAsset?.status !== "READY"
  ) {
    throw new HttpError(409, "A video lesson can only be published once its video is ready");
  }

  return runQuery(() => prisma.lesson.update({ where: { id: lessonId }, data: input }), {
    notFound: "Lesson not found"
  });
}

/**
 * Grants course access as a deliberate administrative business operation
 * (e.g. an offline payment or scholarship). This is the only enrolment path
 * until a payment provider is integrated; students can never call it.
 */
export async function grantEnrollment(courseId: string, input: GrantEnrollmentInput) {
  const prisma = requirePrismaClient();
  const [course, user] = await Promise.all([
    runQuery(() => prisma.course.findUnique({ where: { id: courseId }, select: { id: true } })),
    runQuery(() =>
      prisma.user.findFirst({
        where: { email: { equals: input.email, mode: "insensitive" } },
        select: { id: true }
      })
    )
  ]);
  if (!course) throw new HttpError(404, "Course not found");
  if (!user) throw new HttpError(404, "No user with this email has signed in yet");

  const expiresAt = input.expiresAt ?? null;
  if (expiresAt && expiresAt <= new Date()) {
    throw new HttpError(400, "expiresAt must be in the future");
  }

  return runQuery(() =>
    prisma.enrollment.upsert({
      where: { userId_courseId: { userId: user.id, courseId } },
      create: {
        userId: user.id,
        courseId,
        status: "ACTIVE",
        source: "ADMIN_GRANT",
        enrolledAt: new Date(),
        expiresAt
      },
      update: { status: "ACTIVE", expiresAt, cancelledAt: null },
      select: {
        id: true,
        userId: true,
        courseId: true,
        status: true,
        source: true,
        expiresAt: true
      }
    })
  );
}

export async function cancelEnrollment(enrollmentId: string) {
  const prisma = requirePrismaClient();
  return runQuery(
    () =>
      prisma.enrollment.update({
        where: { id: enrollmentId },
        data: { status: "CANCELLED", cancelledAt: new Date() },
        select: { id: true, status: true, cancelledAt: true }
      }),
    { notFound: "Enrolment not found" }
  );
}
