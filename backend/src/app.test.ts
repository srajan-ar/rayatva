import { describe, expect, it, vi } from "vitest";
import request from "supertest";

vi.mock("./database/prisma.js", () => ({
  checkDatabaseConnection: vi.fn().mockResolvedValue(false),
}));

import app from "./app.js";

describe("RAYATVA API", () => {
  it("returns a healthy status from the health endpoint", async () => {
    const response = await request(app).get("/api/v1/health");

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.message).toBe("RAYATVA API is running");
    expect(response.body.data.service).toBe("rayatva-backend");
    expect(response.body.data.status).toBe("healthy");
    expect(new Date(response.body.data.timestamp).toISOString()).toBe(
      response.body.data.timestamp
    );
  });

  it("returns a structured response for unknown routes", async () => {
    const response = await request(app)
      .get("/api/v1/unknown")
      .set("X-Request-ID", "not-found-request-id");

    expect(response.status).toBe(404);
    expect(response.body.success).toBe(false);
    expect(response.body.message).toBe(
      "Route not found: GET /api/v1/unknown"
    );
    expect(response.body.requestId).toBe("not-found-request-id");
  });

  it("creates and exposes a request ID", async () => {
    const response = await request(app)
      .get("/api/v1/health")
      .set("X-Request-ID", "test-request-id");

    expect(response.headers["x-request-id"]).toBe("test-request-id");
  });

  it("allows a configured frontend origin", async () => {
    const response = await request(app)
      .get("/api/v1/health")
      .set("Origin", "http://localhost:3000");

    expect(response.status).toBe(200);
    expect(response.headers["access-control-allow-origin"]).toBe(
      "http://localhost:3000"
    );
  });

  it("rejects an unconfigured frontend origin", async () => {
    const response = await request(app)
      .get("/api/v1/health")
      .set("Origin", "https://unapproved.example.com");

    expect(response.status).toBe(403);
  });

  it("keeps liveness independent of database configuration", async () => {
    const response = await request(app).get("/api/v1/health");

    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe("healthy");
  });

  it("reports database not ready when the database is unavailable", async () => {
    const response = await request(app).get("/api/v1/health/ready");

    expect(response.status).toBe(503);
    expect(response.body.success).toBe(false);
    expect(response.body.data.database).toBe("unhealthy");
  });
});
