import { env } from "../../config/env.js";
import { HttpError } from "../../errors/http-error.js";
import { toVideoHttpError } from "../../errors/video-error.js";
import type { AuthenticatedUser } from "../auth/auth.types.js";
import { requireVideoProvider } from "../video/video.provider.js";
import { loadAccessibleLesson } from "./lesson-access.js";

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
 * and returns short-lived signed URLs. Nothing the browser sends besides the
 * lesson id is trusted.
 */
export async function authorizeLessonPlayback(
  user: AuthenticatedUser,
  lessonId: string
): Promise<LessonPlayback> {
  const lesson = await loadAccessibleLesson(user, lessonId);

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
