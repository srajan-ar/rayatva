import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    env: {
      NODE_ENV: "test",
      PORT: "5000",
      FRONTEND_URL: "http://localhost:3000"
    }
  }
});
