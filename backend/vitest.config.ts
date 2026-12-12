import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    exclude: ["dist/**", "node_modules/**", "src/integration/**"],
    env: {
      NODE_ENV: "test",
      PORT: "5000",
      FRONTEND_URL: "http://localhost:3000"
    }
  }
});
