import { getPrismaClient } from "../database/prisma.js";
import type { CreateEnquiryInput } from "../validation/enquiry.validation.js";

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

export async function createEnquiry(
  input: CreateEnquiryInput
): Promise<EnquiryRecord> {
  const prisma = getPrismaClient();
  if (!prisma) {
    throw new Error("Database is not configured");
  }

  const enquiry = await prisma.enquiry.create({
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

  return enquiry;
}
