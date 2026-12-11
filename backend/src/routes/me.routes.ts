import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import {
  getCourse,
  getLessonPlayback,
  listCourses,
  updateLessonProgress
} from "../controllers/me.controller.js";

const router = Router();

// Student identity always comes from the verified token, never from the request.
router.use(requireAuth);

router.get("/courses", listCourses);
router.get("/courses/:courseId", getCourse);
router.get("/lessons/:lessonId/playback", getLessonPlayback);
router.patch("/lessons/:lessonId/progress", updateLessonProgress);

export default router;
