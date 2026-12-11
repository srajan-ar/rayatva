export type EnrollmentStatus = "PENDING" | "ACTIVE" | "CANCELLED" | "EXPIRED" | "REFUNDED";

export interface EnrollmentLike {
  status: EnrollmentStatus;
  expiresAt: Date | null;
}

/**
 * The single rule for course access: an ACTIVE enrolment that has not passed
 * its expiry. Payment flags, client state or progress never grant access.
 */
export function isEnrollmentActive(
  enrollment: EnrollmentLike | null | undefined,
  now: Date = new Date()
): boolean {
  if (!enrollment || enrollment.status !== "ACTIVE") return false;
  return enrollment.expiresAt === null || enrollment.expiresAt > now;
}
