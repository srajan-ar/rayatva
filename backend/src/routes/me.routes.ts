import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import { getLessonPlayback } from "../controllers/me.controller.js";

const router = Router();

// Student identity always comes from the verified token, never from the request.
router.use(requireAuth);

router.get("/lessons/:lessonId/playback", getLessonPlayback);

export default router;
