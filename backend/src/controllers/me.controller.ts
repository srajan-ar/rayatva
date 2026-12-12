import type { NextFunction, Request, Response } from "express";
import { currentUser } from "../middleware/auth.middleware.js";
import { authorizeLessonPlayback } from "../services/learning/playback.service.js";
import { getMyCourse, getMyProfile, listMyCourses } from "../services/learning/student.service.js";
import { recordLessonProgress } from "../services/learning/progress.service.js";
import { progressUpdateSchema } from "../validation/progress.validation.js";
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

export async function listCourses(_req: Request, res: Response, next: NextFunction) {
  try {
    res.setHeader("Cache-Control", "no-store, private");
    res.json({ success: true, data: await listMyCourses(currentUser(res)) });
  } catch (error) {
    next(error);
  }
}

export async function getCourse(req: Request, res: Response, next: NextFunction) {
  try {
    const courseId = parseOrThrow(idSchema, req.params["courseId"], "Invalid course id");
    res.setHeader("Cache-Control", "no-store, private");
    res.json({ success: true, data: await getMyCourse(currentUser(res), courseId) });
  } catch (error) {
    next(error);
  }
}

export async function updateLessonProgress(req: Request, res: Response, next: NextFunction) {
  try {
    const lessonId = parseOrThrow(idSchema, req.params["lessonId"], "Invalid lesson id");
    const update = parseOrThrow(progressUpdateSchema, req.body, "Invalid progress update");
    const progress = await recordLessonProgress(currentUser(res), lessonId, update);
    res.setHeader("Cache-Control", "no-store, private");
    res.json({ success: true, data: progress });
  } catch (error) {
    next(error);
  }
}

export async function getProfile(_req: Request, res: Response, next: NextFunction) {
  try {
    res.setHeader("Cache-Control", "no-store, private");
    res.json({ success: true, data: await getMyProfile(currentUser(res)) });
  } catch (error) {
    next(error);
  }
}
