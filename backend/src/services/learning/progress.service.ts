import { requirePrismaClient } from "../../database/prisma.js";
import { HttpError } from "../../errors/http-error.js";
import type { AuthenticatedUser } from "../auth/auth.types.js";
import { runQuery } from "./db.js";
import { loadAccessibleLesson } from "./lesson-access.js";

/** Seconds of tolerance for player clocks running slightly past the stored duration. */
export const PROGRESS_DURATION_TOLERANCE_SECONDS = 5;
/** Share of a video that must be reached before it can be marked complete. */
export const COMPLETION_THRESHOLD = 0.9;

export interface ProgressUpdate {
  positionSeconds: number;
  completed?: boolean;
}

/**
 * Validates a progress report against the lesson. Throws for impossible
 * positions; returns the position to store and whether completion is
 * accepted. Progress is learning data only: it never affects access.
 */
export function evaluateProgress(
  lesson: { type: string; durationSeconds: number | null },
  update: ProgressUpdate
): { positionSeconds: number; completes: boolean } {
  const duration = lesson.durationSeconds;
  let position = update.positionSeconds;

  if (duration !== null && duration > 0) {
    if (position > duration + PROGRESS_DURATION_TOLERANCE_SECONDS) {
      throw new HttpError(400, "Progress position exceeds the lesson duration");
    }
    position = Math.min(position, duration);
  }

  if (!update.completed) return { positionSeconds: position, completes: false };

  // Video completion requires actually reaching (near) the end of the video.
  if (lesson.type === "VIDEO") {
    if (duration === null || duration <= 0) {
      throw new HttpError(409, "Completion cannot be recorded until the video duration is known");
    }
    if (position < duration * COMPLETION_THRESHOLD) {
      throw new HttpError(400, "The lesson has not been watched far enough to complete it");
    }
  }

  return { positionSeconds: position, completes: true };
}

export async function recordLessonProgress(
  user: AuthenticatedUser,
  lessonId: string,
  update: ProgressUpdate
) {
  const lesson = await loadAccessibleLesson(user, lessonId);
  const { positionSeconds, completes } = evaluateProgress(lesson, update);
  const prisma = requirePrismaClient();
  const now = new Date();

  const select = {
    positionSeconds: true,
    completed: true,
    completedAt: true,
    lastWatchedAt: true
  } as const;

  // Upsert on (userId, lessonId) keeps duplicate or concurrent reports to one
  // row. Completion is sticky: a later report never un-completes a lesson.
  const existing = await runQuery(() =>
    prisma.lessonProgress.findUnique({
      where: { userId_lessonId: { userId: user.id, lessonId: lesson.id } },
      select: { completed: true }
    })
  );

  return runQuery(() =>
    prisma.lessonProgress.upsert({
      where: { userId_lessonId: { userId: user.id, lessonId: lesson.id } },
      create: {
        userId: user.id,
        lessonId: lesson.id,
        positionSeconds,
        completed: completes,
        completedAt: completes ? now : null,
        lastWatchedAt: now
      },
      update: {
        positionSeconds,
        lastWatchedAt: now,
        ...(completes && !existing?.completed ? { completed: true, completedAt: now } : {})
      },
      select
    })
  );
}
