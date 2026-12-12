import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import {
  authenticatedIpLimiter,
  playbackLimiter,
  progressLimiter
} from "../middleware/rate-limit.middleware.js";
import {
  getCourse,
  getLessonPlayback,
  getProfile,
  listCourses,
  updateLessonProgress
} from "../controllers/me.controller.js";

const router = Router();

// Student identity always comes from the verified token, never from the request.
router.use(authenticatedIpLimiter, requireAuth);

router.get("/", getProfile);
router.get("/courses", listCourses);
router.get("/courses/:courseId", getCourse);
router.get("/lessons/:lessonId/playback", playbackLimiter, getLessonPlayback);
router.patch("/lessons/:lessonId/progress", progressLimiter, updateLessonProgress);

export default router;
