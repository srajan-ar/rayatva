import { env } from "../config/env.js";
import type { EmailProvider } from "./email.types.js";
import { ResendEmailProvider } from "./resend.email.provider.js";

export function getEmailProvider(): EmailProvider | null {
  if (!env.EMAIL_NOTIFICATIONS_ENABLED) {
    return null;
  }

  if (env.EMAIL_PROVIDER === "resend") {
    return new ResendEmailProvider();
  }

  return null;
}
