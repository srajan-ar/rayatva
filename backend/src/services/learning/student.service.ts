import { requirePrismaClient } from "../../database/prisma.js";
import { HttpError } from "../../errors/http-error.js";
import type { AuthenticatedUser } from "../auth/auth.types.js";
import { toPrice } from "./course.service.js";
import { runQuery } from "./db.js";
import { isEnrollmentActive } from "./entitlement.js";

/** The signed-in user's own profile; the role tells the UI which areas to show. */
export async function getMyProfile(user: AuthenticatedUser) {
  const prisma = requirePrismaClient();
  const profile = await runQuery(() =>
    prisma.user.findUnique({
      where: { id: user.id },
      select: { id: true, email: true, displayName: true, role: true }
    })
  );
  if (!profile) throw new HttpError(404, "User not found");
  return profile;
}

/** Courses the user can currently access, with completion counts. */
export async function listMyCourses(user: AuthenticatedUser) {
  const prisma = requirePrismaClient();
  const enrollments = await runQuery(() =>
    prisma.enrollment.findMany({
      where: { userId: user.id, status: "ACTIVE", course: { status: "PUBLISHED" } },
      orderBy: { enrolledAt: "desc" },
      select: {
        status: true,
        expiresAt: true,
        enrolledAt: true,
        course: {
          select: {
            id: true,
            slug: true,
            title: true,
            shortDescription: true,
            thumbnailUrl: true,
            modules: {
              select: {
                lessons: {
                  where: { status: "PUBLISHED" },
                  select: {
                    id: true,
                    progress: {
                      where: { userId: user.id, completed: true },
                      select: { id: true }
                    }
                  }
                }
              }
            }
          }
        }
      }
    })
  );

  const now = new Date();
  return enrollments
    .filter((enrollment) => isEnrollmentActive(enrollment, now))
    .map(({ course, enrolledAt, expiresAt }) => {
      const lessons = course.modules.flatMap((module) => module.lessons);
      const { modules, ...summary } = course;
      return {
        ...summary,
        enrolledAt,
        expiresAt,
        lessonCount: lessons.length,
        completedLessonCount: lessons.filter((lesson) => lesson.progress.length > 0).length
      };
    });
}

/**
 * Course outline for an entitled user, with the user's own progress. Course
 * and enrolment are resolved on the server from the authenticated user.
 */
export async function getMyCourse(user: AuthenticatedUser, courseId: string) {
  const prisma = requirePrismaClient();
  const isAdmin = user.role === "ADMIN";

  const course = await runQuery(() =>
    prisma.course.findUnique({
      where: { id: courseId },
      select: {
        id: true,
        slug: true,
        title: true,
        shortDescription: true,
        description: true,
        thumbnailUrl: true,
        priceAmount: true,
        currency: true,
        status: true,
        modules: {
          orderBy: [{ position: "asc" }, { createdAt: "asc" }],
          select: {
            id: true,
            title: true,
            description: true,
            position: true,
            lessons: {
              where: isAdmin ? { status: { not: "ARCHIVED" } } : { status: "PUBLISHED" },
              orderBy: [{ position: "asc" }, { createdAt: "asc" }],
              select: {
                id: true,
                title: true,
                description: true,
                position: true,
                type: true,
                durationSeconds: true,
                activeVideoAsset: { select: { status: true } },
                progress: {
                  where: { userId: user.id },
                  select: {
                    positionSeconds: true,
                    completed: true,
                    completedAt: true,
                    lastWatchedAt: true
                  }
                }
              }
            }
          }
        }
      }
    })
  );

  if (!course || (!isAdmin && course.status !== "PUBLISHED")) {
    throw new HttpError(404, "Course not found");
  }

  if (!isAdmin) {
    const enrollment = await runQuery(() =>
      prisma.enrollment.findUnique({
        where: { userId_courseId: { userId: user.id, courseId } },
        select: { status: true, expiresAt: true }
      })
    );
    if (!isEnrollmentActive(enrollment)) {
      throw new HttpError(403, "An active enrolment is required for this course");
    }
  }

  const { priceAmount, currency, status, modules, ...rest } = course;
  return {
    ...rest,
    price: toPrice(priceAmount, currency),
    modules: modules.map((module) => ({
      ...module,
      lessons: module.lessons.map(({ activeVideoAsset, progress, ...lesson }) => ({
        ...lesson,
        videoReady: activeVideoAsset?.status === "READY",
        progress: progress[0] ?? null
      }))
    }))
  };
}
