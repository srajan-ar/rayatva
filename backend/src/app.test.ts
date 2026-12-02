import { describe, expect, it } from "vitest";
import request from "supertest";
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
    const response = await request(app).get("/api/v1/unknown");

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      success: false,
      message: "Route not found: GET /api/v1/unknown"
    });
  });
});
