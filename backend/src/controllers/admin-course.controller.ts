import type { NextFunction, Request, RequestHandler, Response } from "express";
import {
  cancelEnrollment,
  createCourse,
  createLesson,
  createModule,
  getCourseForAdmin,
  grantEnrollment,
  listCoursesForAdmin,
  updateCourse,
  updateLesson
} from "../services/learning/course.service.js";
import { idSchema, parseOrThrow } from "../validation/common.validation.js";
import {
  createCourseSchema,
  createLessonSchema,
  createModuleSchema,
  grantEnrollmentSchema,
  updateCourseSchema,
  updateLessonSchema
} from "../validation/course.validation.js";

function handler(action: (req: Request) => Promise<unknown>, status = 200): RequestHandler {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await action(req);
      res.setHeader("Cache-Control", "no-store");
      res.status(status).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };
}

const param = (req: Request, name: string) =>
  parseOrThrow(idSchema, req.params[name], `Invalid ${name}`);

export const adminListCourses = handler(() => listCoursesForAdmin());

export const adminCreateCourse = handler(
  (req) => createCourse(parseOrThrow(createCourseSchema, req.body, "Invalid course")),
  201
);

export const adminUpdateCourse = handler((req) =>
  updateCourse(
    param(req, "courseId"),
    parseOrThrow(updateCourseSchema, req.body, "Invalid course update")
  )
);

export const adminGetCourse = handler((req) => getCourseForAdmin(param(req, "courseId")));

export const adminCreateModule = handler(
  (req) =>
    createModule(
      param(req, "courseId"),
      parseOrThrow(createModuleSchema, req.body, "Invalid module")
    ),
  201
);

export const adminCreateLesson = handler(
  (req) =>
    createLesson(
      param(req, "moduleId"),
      parseOrThrow(createLessonSchema, req.body, "Invalid lesson")
    ),
  201
);

export const adminUpdateLesson = handler((req) =>
  updateLesson(
    param(req, "lessonId"),
    parseOrThrow(updateLessonSchema, req.body, "Invalid lesson update")
  )
);

export const adminGrantEnrollment = handler(
  (req) =>
    grantEnrollment(
      param(req, "courseId"),
      parseOrThrow(grantEnrollmentSchema, req.body, "Invalid enrolment grant")
    ),
  201
);

export const adminCancelEnrollment = handler((req) => cancelEnrollment(param(req, "enrollmentId")));
