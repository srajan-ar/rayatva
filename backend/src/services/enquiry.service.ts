import { getPrismaClient } from "../database/prisma.js";
import type { CreateEnquiryInput } from "../validation/enquiry.validation.js";
import { classifyDatabaseError } from "../errors/database-error.js";

export interface EnquiryRecord {
  id: string;
  service: string;
  name: string;
  email: string;
  phone: string | null;
  message: string;
  status: string;
  createdAt: Date;
}

export async function createEnquiry(input: CreateEnquiryInput): Promise<EnquiryRecord> {
  const prisma = getPrismaClient();
  if (!prisma) {
    throw classifyDatabaseError({ code: "P1001" });
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const enquiry = await tx.enquiry.create({
        data: {
          service: input.service,
          name: input.name,
          email: input.email,
          phone: input.phone || null,
          message: input.message
        },
        select: {
          id: true,
          service: true,
          name: true,
          email: true,
          phone: true,
          message: true,
          status: true,
          createdAt: true
        }
      });

      await tx.notificationOutbox.create({
        data: {
          enquiryId: enquiry.id,
          status: "PENDING",
          nextAttemptAt: new Date()
        }
      });

      return enquiry;
    });
  } catch (error) {
    throw classifyDatabaseError(error);
  }
}
