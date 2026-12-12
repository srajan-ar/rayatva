import { Router } from "express";
import { requireAuth, requireRole } from "../middleware/auth.middleware.js";
import { authenticatedIpLimiter, uploadLimiter } from "../middleware/rate-limit.middleware.js";
import { createVideoUpload, deleteVideo, getVideo } from "../controllers/admin-video.controller.js";
import {
  adminCancelEnrollment,
  adminCreateCourse,
  adminCreateLesson,
  adminCreateModule,
  adminGetCourse,
  adminGrantEnrollment,
  adminListCourses,
  adminUpdateCourse,
  adminUpdateLesson
} from "../controllers/admin-course.controller.js";

const router = Router();

// Every admin route requires a verified token and the ADMIN role from the database.
router.use(authenticatedIpLimiter, requireAuth, requireRole("ADMIN"));

router.get("/courses", adminListCourses);
router.post("/courses", adminCreateCourse);
router.get("/courses/:courseId", adminGetCourse);
router.patch("/courses/:courseId", adminUpdateCourse);
router.post("/courses/:courseId/modules", adminCreateModule);
router.post("/modules/:moduleId/lessons", adminCreateLesson);
router.patch("/lessons/:lessonId", adminUpdateLesson);
router.post("/courses/:courseId/enrollments", adminGrantEnrollment);
router.post("/enrollments/:enrollmentId/cancel", adminCancelEnrollment);

router.post("/lessons/:lessonId/video-upload", uploadLimiter, createVideoUpload);
router.get("/videos/:videoId", getVideo);
router.delete("/videos/:videoId", deleteVideo);

export default router;
