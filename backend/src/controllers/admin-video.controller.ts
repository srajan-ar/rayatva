import type { NextFunction, Request, Response } from "express";
import { currentUser } from "../middleware/auth.middleware.js";
import {
  createLessonVideoUpload,
  deleteVideoAsset,
  getVideoAssetForAdmin,
  syncVideoAsset
} from "../services/video/video.service.js";
import { idSchema, parseOrThrow } from "../validation/common.validation.js";
import { createVideoUploadSchema } from "../validation/video.validation.js";

export async function createVideoUpload(req: Request, res: Response, next: NextFunction) {
  try {
    const lessonId = parseOrThrow(idSchema, req.params["lessonId"], "Invalid lesson id");
    const body = parseOrThrow(createVideoUploadSchema, req.body, "Invalid upload request");
    const user = currentUser(res);

    const session = await createLessonVideoUpload({
      lessonId,
      adminUserId: user.id,
      method: body.method,
      uploadLengthBytes: body.uploadLengthBytes,
      fileName: body.fileName
    });

    res.setHeader("Cache-Control", "no-store");
    res.status(201).json({ success: true, data: session });
  } catch (error) {
    next(error);
  }
}

export async function getVideo(req: Request, res: Response, next: NextFunction) {
  try {
    const videoId = parseOrThrow(idSchema, req.params["videoId"], "Invalid video id");
    const refresh = req.query["refresh"] === "true";
    const video = refresh ? await syncVideoAsset(videoId) : await getVideoAssetForAdmin(videoId);
    res.json({ success: true, data: video });
  } catch (error) {
    next(error);
  }
}

export async function deleteVideo(req: Request, res: Response, next: NextFunction) {
  try {
    const videoId = parseOrThrow(idSchema, req.params["videoId"], "Invalid video id");
    await deleteVideoAsset(videoId);
    res.status(204).end();
  } catch (error) {
    next(error);
  }
}
