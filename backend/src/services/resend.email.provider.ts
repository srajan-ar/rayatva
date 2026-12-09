import { env } from "../config/env.js";
import type { EmailProvider, EnquiryEmailData, EmailDeliveryResult } from "./email.types.js";

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export interface ResendEmailConfig {
  apiKey: string;
  from: string;
  recipients: string[];
  timeoutMs: number;
}

export class ResendEmailProvider implements EmailProvider {
  constructor(private readonly config?: ResendEmailConfig) {}

  async sendEnquiry(data: EnquiryEmailData): Promise<EmailDeliveryResult> {
    const apiKey = this.config?.apiKey || env.RESEND_API_KEY;
    const from = this.config?.from || env.EMAIL_FROM;
    const recipients = this.config?.recipients || env.EMAIL_TO;
    const timeoutMs = this.config?.timeoutMs || env.EMAIL_TIMEOUT_MS;

    if (!apiKey || !from || !recipients?.length) {
      return { accepted: false, errorCode: "EMAIL_NOT_CONFIGURED", retryable: false };
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          from,
          to: recipients,
          subject: `RAYATVA enquiry — ${data.service}`,
          text: [
            "New RAYATVA enquiry",
            `Service: ${data.service}`,
            `Name: ${data.name}`,
            `Email: ${data.email}`,
            `Phone: ${data.phone || "Not provided"}`,
            "",
            data.message,
            "",
            `Enquiry ID: ${data.id}`
          ].join("\n"),
          html: `<h2>New RAYATVA enquiry</h2>
<p><strong>Service:</strong> ${escapeHtml(data.service)}</p>
<p><strong>Name:</strong> ${escapeHtml(data.name)}</p>
<p><strong>Email:</strong> ${escapeHtml(data.email)}</p>
<p><strong>Phone:</strong> ${escapeHtml(data.phone || "Not provided")}</p>
<p><strong>Message:</strong></p>
<p>${escapeHtml(data.message).replaceAll("\n", "<br>")}</p>
<p><small>Enquiry ID: ${escapeHtml(data.id)}</small></p>`
        }),
        signal: controller.signal
      });

      const payload = (await response.json().catch(() => null)) as {
        id?: string;
        message?: string;
      } | null;

      if (!response.ok) {
        const permanent = [400, 401, 403, 404, 422].includes(response.status);
        return {
          accepted: false,
          errorCode: `PROVIDER_HTTP_${response.status}`,
          retryable: !permanent
        };
      }

      if (!payload?.id) {
        return { accepted: false, errorCode: "PROVIDER_RESPONSE_MISSING_ID", retryable: true };
      }

      return { accepted: true, providerMessageId: payload.id };
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return { accepted: false, errorCode: "EMAIL_TIMEOUT", retryable: true };
      }
      return { accepted: false, errorCode: "EMAIL_PROVIDER_ERROR", retryable: true };
    } finally {
      clearTimeout(timeout);
    }
  }
}
