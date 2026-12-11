import { requirePrismaClient } from "../../database/prisma.js";
import { HttpError } from "../../errors/http-error.js";
import type { AuthenticatedUser } from "../auth/auth.types.js";
import { runQuery } from "./db.js";
import { isEnrollmentActive } from "./entitlement.js";

/**
 * Loads a lesson the user is entitled to. The course is derived from the
 * lesson on the server. Students need a published course and lesson and an
 * active enrolment; administrators may access any lesson for preview.
 * Unpublished content is reported as missing so its existence is not revealed.
 */
export async function loadAccessibleLesson(user: AuthenticatedUser, lessonId: string) {
  const prisma = requirePrismaClient();

  const lesson = await runQuery(() =>
    prisma.lesson.findUnique({
      where: { id: lessonId },
      select: {
        id: true,
        type: true,
        status: true,
        durationSeconds: true,
        module: { select: { course: { select: { id: true, status: true } } } },
        activeVideoAsset: { select: { providerVideoId: true, status: true } }
      }
    })
  );

  const isAdmin = user.role === "ADMIN";
  const course = lesson?.module.course;
  if (
    !lesson ||
    !course ||
    (!isAdmin && (course.status !== "PUBLISHED" || lesson.status !== "PUBLISHED"))
  ) {
    throw new HttpError(404, "Lesson not found");
  }

  if (!isAdmin) {
    const enrollment = await runQuery(() =>
      prisma.enrollment.findUnique({
        where: { userId_courseId: { userId: user.id, courseId: course.id } },
        select: { status: true, expiresAt: true }
      })
    );
    if (!isEnrollmentActive(enrollment)) {
      throw new HttpError(403, "An active enrolment is required to access this lesson");
    }
  }

  return lesson;
}
