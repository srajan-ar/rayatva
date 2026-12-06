import type { NextFunction, Request, Response } from "express";
import { HttpError } from "../errors/http-error.js";
import { createEnquiry } from "../services/enquiry.service.js";
import { createEnquirySchema } from "../validation/enquiry.validation.js";

export async function submitEnquiry(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const parsed = createEnquirySchema.safeParse(req.body);

  if (!parsed.success) {
    next(
      new HttpError(400, "Invalid enquiry submission", {
        issues: parsed.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message
        }))
      })
    );
    return;
  }

  try {
    const enquiry = await createEnquiry(parsed.data);

    res.status(201).json({
      success: true,
      message: "Enquiry submitted successfully",
      data: {
        id: enquiry.id,
        service: enquiry.service,
        status: enquiry.status,
        createdAt: enquiry.createdAt
      }
    });
  } catch (error) {
    next(
      error instanceof HttpError
        ? error
        : new HttpError(503, "Enquiry service is temporarily unavailable")
    );
  }
}
