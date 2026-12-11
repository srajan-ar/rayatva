import type { NextFunction, Request, Response } from "express";
import { currentUser } from "../middleware/auth.middleware.js";
import { authorizeLessonPlayback } from "../services/learning/playback.service.js";
import { idSchema, parseOrThrow } from "../validation/common.validation.js";

export async function getLessonPlayback(req: Request, res: Response, next: NextFunction) {
  try {
    const lessonId = parseOrThrow(idSchema, req.params["lessonId"], "Invalid lesson id");
    const playback = await authorizeLessonPlayback(currentUser(res), lessonId);
    // Signed URLs are per-user and short-lived: never cache them.
    res.setHeader("Cache-Control", "no-store, private");
    res.json({ success: true, data: playback });
  } catch (error) {
    next(error);
  }
}
