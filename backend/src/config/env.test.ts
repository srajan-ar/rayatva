import { describe, expect, it } from "vitest";
import { parseEnvironment } from "./env.js";

const productionBase = {
  NODE_ENV: "production",
  PORT: "5000",
  FRONTEND_URL: "https://rayatva.example.com",
  TRUST_PROXY: "1",
  DATABASE_URL: "postgresql://user:password@db.example.com:5432/postgres",
  DIRECT_URL: "postgresql://user:password@db.example.com:5432/postgres",
  API_RATE_LIMIT_WINDOW_MS: "900000",
  API_RATE_LIMIT_MAX: "100",
  ENQUIRY_RATE_LIMIT_WINDOW_MS: "900000",
  ENQUIRY_RATE_LIMIT_MAX: "10"
};

describe("parseEnvironment", () => {
  it("accepts a complete production configuration", () => {
    expect(parseEnvironment(productionBase).NODE_ENV).toBe("production");
  });

  it("rejects missing production database settings", () => {
    expect(() =>
      parseEnvironment({
        ...productionBase,
        DATABASE_URL: "",
        DIRECT_URL: ""
      })
    ).toThrow(/DATABASE_URL|DIRECT_URL/);
  });

  it("rejects invalid database URLs", () => {
    expect(() =>
      parseEnvironment({
        ...productionBase,
        DATABASE_URL: "https://db.example.com"
      })
    ).toThrow(/DATABASE_URL/);
  });

  it("rejects invalid frontend origins", () => {
    expect(() =>
      parseEnvironment({
        ...productionBase,
        FRONTEND_URL: "not-a-url"
      })
    ).toThrow(/FRONTEND_URL/);
  });

  it("rejects development origins in production", () => {
    expect(() =>
      parseEnvironment({
        ...productionBase,
        FRONTEND_URL: "http://localhost:3000"
      })
    ).toThrow(/FRONTEND_URL/);
  });

  it("rejects unconfigured proxy trust in production", () => {
    expect(() =>
      parseEnvironment({
        ...productionBase,
        TRUST_PROXY: "false"
      })
    ).toThrow(/TRUST_PROXY/);
  });

  it("rejects invalid numeric settings", () => {
    expect(() =>
      parseEnvironment({
        ...productionBase,
        API_RATE_LIMIT_MAX: "0"
      })
    ).toThrow(/API_RATE_LIMIT_MAX/);
  });

  it("does not include secret values in validation errors", () => {
    const secret = "postgresql://secret-user:secret-password@db.example.com/postgres";

    try {
      parseEnvironment({
        ...productionBase,
        DATABASE_URL: secret,
        API_RATE_LIMIT_MAX: "0"
      });
    } catch (error) {
      expect(String(error)).not.toContain("secret-user");
      expect(String(error)).not.toContain("secret-password");
    }
  });

  it("keeps development defaults convenient", () => {
    const parsed = parseEnvironment({ NODE_ENV: "development" });

    expect(parsed.PORT).toBe(5000);
    expect(parsed.TRUST_PROXY).toBe(false);
  });

  it("rejects enabled production notifications with missing credentials", () => {
    expect(() =>
      parseEnvironment({
        ...productionBase,
        EMAIL_NOTIFICATIONS_ENABLED: "true"
      })
    ).toThrow(/RESEND_API_KEY|EMAIL_FROM|EMAIL_TO/);
  });

  it("accepts complete production notification settings", () => {
    const parsed = parseEnvironment({
      ...productionBase,
      EMAIL_NOTIFICATIONS_ENABLED: "true",
      RESEND_API_KEY: "test-key",
      EMAIL_FROM: "notifications@rayatva.example.com",
      EMAIL_TO: "team@rayatva.example.com"
    });

    expect(parsed.EMAIL_NOTIFICATIONS_ENABLED).toBe(true);
  });

  it("rejects enabled production Cloudflare Stream without credentials", () => {
    expect(() =>
      parseEnvironment({
        ...productionBase,
        CLOUDFLARE_STREAM_ENABLED: "true"
      })
    ).toThrow(/CLOUDFLARE_ACCOUNT_ID|CLOUDFLARE_STREAM_SIGNING_KEY|ALLOWED_ORIGINS/);
  });

  it("accepts complete production Cloudflare Stream settings", () => {
    const parsed = parseEnvironment({
      ...productionBase,
      CLOUDFLARE_STREAM_ENABLED: "true",
      CLOUDFLARE_ACCOUNT_ID: "account-id",
      CLOUDFLARE_STREAM_API_TOKEN: "token",
      CLOUDFLARE_STREAM_CUSTOMER_CODE: "abc123",
      CLOUDFLARE_STREAM_SIGNING_KEY_ID: "key-id",
      CLOUDFLARE_STREAM_SIGNING_KEY: "a2V5",
      CLOUDFLARE_STREAM_WEBHOOK_SECRET: "secret",
      CLOUDFLARE_STREAM_ALLOWED_ORIGINS: "rayatva.example.com, *.rayatva.example.com"
    });

    expect(parsed.CLOUDFLARE_STREAM_ALLOWED_ORIGINS).toEqual([
      "rayatva.example.com",
      "*.rayatva.example.com"
    ]);
    expect(parsed.CLOUDFLARE_STREAM_PLAYBACK_TOKEN_TTL_SECONDS).toBe(7200);
  });

  it("rejects allowed origins with a scheme and over-long playback tokens", () => {
    expect(() =>
      parseEnvironment({ ...productionBase, CLOUDFLARE_STREAM_ALLOWED_ORIGINS: "https://a.com" })
    ).toThrow(/CLOUDFLARE_STREAM_ALLOWED_ORIGINS/);
    expect(() =>
      parseEnvironment({ ...productionBase, CLOUDFLARE_STREAM_PLAYBACK_TOKEN_TTL_SECONDS: "90000" })
    ).toThrow(/CLOUDFLARE_STREAM_PLAYBACK_TOKEN_TTL_SECONDS/);
  });
});
