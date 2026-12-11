import { Router } from "express";
import { getCourse, listCourses } from "../controllers/course.controller.js";

const router = Router();

router.get("/", listCourses);
router.get("/:slug", getCourse);

export default router;
