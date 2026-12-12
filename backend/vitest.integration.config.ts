import { generateKeyPairSync } from "node:crypto";
import { defineConfig } from "vitest/config";
import { INTEGRATION_DB_URL, SUPABASE_URL, WEBHOOK_SECRET } from "./src/integration/constants.js";

// Throwaway Stream signing key: playback URLs are signed locally, never sent anywhere.
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/integration/**/*.int.test.ts"],
    globalSetup: ["src/integration/global-setup.ts"],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 120_000,
    env: {
      NODE_ENV: "test",
      PORT: "5000",
      FRONTEND_URL: "http://localhost:3000",
      DATABASE_URL: INTEGRATION_DB_URL,
      DIRECT_URL: INTEGRATION_DB_URL,
      DATABASE_SSL_CA_FILE: "",
      AUTH_PROVIDER: "supabase",
      SUPABASE_URL,
      CLOUDFLARE_STREAM_ENABLED: "true",
      CLOUDFLARE_ACCOUNT_ID: "local-account",
      CLOUDFLARE_STREAM_API_TOKEN: "local-token-not-used",
      CLOUDFLARE_STREAM_CUSTOMER_CODE: "local",
      CLOUDFLARE_STREAM_SIGNING_KEY_ID: "local-signing-key",
      CLOUDFLARE_STREAM_SIGNING_KEY: privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
      CLOUDFLARE_STREAM_WEBHOOK_SECRET: WEBHOOK_SECRET,
      CLOUDFLARE_STREAM_ALLOWED_ORIGINS: "localhost:3000",
      STREAM_TEST_PUBLIC_KEY: publicKey.export({ type: "spki", format: "pem" }).toString(),
      API_RATE_LIMIT_MAX: "10000",
      AUTHENTICATED_RATE_LIMIT_MAX: "10000",
      PLAYBACK_RATE_LIMIT_MAX: "10000",
      PROGRESS_RATE_LIMIT_MAX: "10000",
      ENQUIRY_RATE_LIMIT_MAX: "500"
    }
  }
});
