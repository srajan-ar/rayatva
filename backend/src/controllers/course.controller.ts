import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import {
  getPublishedCourseBySlug,
  listPublishedCourses
} from "../services/learning/course.service.js";
import { parseOrThrow } from "../validation/common.validation.js";

const slugParam = z
  .string()
  .trim()
  .toLowerCase()
  .min(1)
  .max(120)
  .regex(/^[a-z0-9-]+$/);

export async function listCourses(_req: Request, res: Response, next: NextFunction) {
  try {
    res.setHeader("Cache-Control", "public, max-age=60");
    res.json({ success: true, data: await listPublishedCourses() });
  } catch (error) {
    next(error);
  }
}

export async function getCourse(req: Request, res: Response, next: NextFunction) {
  try {
    const slug = parseOrThrow(slugParam, req.params["slug"], "Invalid course slug");
    res.setHeader("Cache-Control", "public, max-age=60");
    res.json({ success: true, data: await getPublishedCourseBySlug(slug) });
  } catch (error) {
    next(error);
  }
}
