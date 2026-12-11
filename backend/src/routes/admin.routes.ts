import { Router } from "express";
import { requireAuth, requireRole } from "../middleware/auth.middleware.js";
import { createVideoUpload, deleteVideo, getVideo } from "../controllers/admin-video.controller.js";

const router = Router();

// Every admin route requires a verified token and the ADMIN role from the database.
router.use(requireAuth, requireRole("ADMIN"));

router.post("/lessons/:lessonId/video-upload", createVideoUpload);
router.get("/videos/:videoId", getVideo);
router.delete("/videos/:videoId", deleteVideo);

export default router;
