import { env } from "../../config/env.js";
import { requirePrismaClient } from "../../database/prisma.js";
import { HttpError } from "../../errors/http-error.js";
import { toVideoHttpError } from "../../errors/video-error.js";
import type { AuthenticatedUser } from "../auth/auth.types.js";
import { requireVideoProvider } from "../video/video.provider.js";
import { isEnrollmentActive } from "./entitlement.js";

export interface LessonPlayback {
  lessonId: string;
  hlsUrl: string;
  dashUrl: string;
  iframeUrl: string;
  thumbnailUrl: string;
  expiresAt: Date;
}

/**
 * Authorises playback of a lesson's active video for the authenticated user
 * and returns short-lived signed URLs. The course is derived from the lesson
 * on the server; nothing the browser sends besides the lesson id is trusted.
 * Administrators may preview any lesson.
 */
export async function authorizeLessonPlayback(
  user: AuthenticatedUser,
  lessonId: string
): Promise<LessonPlayback> {
  const prisma = requirePrismaClient();

  let lesson;
  try {
    lesson = await prisma.lesson.findUnique({
      where: { id: lessonId },
      select: {
        id: true,
        type: true,
        status: true,
        module: { select: { course: { select: { id: true, status: true } } } },
        activeVideoAsset: { select: { providerVideoId: true, status: true } }
      }
    });
  } catch (error) {
    throw toVideoHttpError(error);
  }

  const isAdmin = user.role === "ADMIN";
  const course = lesson?.module.course;

  // Unpublished content is indistinguishable from missing content for students.
  if (
    !lesson ||
    !course ||
    (!isAdmin && (course.status !== "PUBLISHED" || lesson.status !== "PUBLISHED"))
  ) {
    throw new HttpError(404, "Lesson not found");
  }

  if (!isAdmin) {
    let enrollment;
    try {
      enrollment = await prisma.enrollment.findUnique({
        where: { userId_courseId: { userId: user.id, courseId: course.id } },
        select: { status: true, expiresAt: true }
      });
    } catch (error) {
      throw toVideoHttpError(error);
    }
    if (!isEnrollmentActive(enrollment)) {
      throw new HttpError(403, "An active enrolment is required to watch this lesson");
    }
  }

  const video = lesson.activeVideoAsset;
  if (lesson.type !== "VIDEO" || !video) {
    throw new HttpError(409, "This lesson has no video available");
  }
  if (video.status !== "READY") {
    throw new HttpError(409, "This lesson's video is still processing");
  }

  try {
    const auth = requireVideoProvider().createPlaybackAuthorization(
      video.providerVideoId,
      env.CLOUDFLARE_STREAM_PLAYBACK_TOKEN_TTL_SECONDS
    );
    return {
      lessonId: lesson.id,
      hlsUrl: auth.hlsUrl,
      dashUrl: auth.dashUrl,
      iframeUrl: auth.iframeUrl,
      thumbnailUrl: auth.thumbnailUrl,
      expiresAt: auth.expiresAt
    };
  } catch (error) {
    throw toVideoHttpError(error);
  }
}
