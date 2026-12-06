import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { HttpError } from "./errors/http-error.js";

vi.mock("./services/enquiry.service.js", () => ({
  createEnquiry: vi.fn()
}));

import app from "./app.js";
import { createEnquiry } from "./services/enquiry.service.js";

const mockedCreateEnquiry = vi.mocked(createEnquiry);

const validEnquiry = {
  service: "DIGITAL_MARKETING",
  name: "  Alex Morgan  ",
  email: "  Alex@Example.COM  ",
  phone: "",
  message: "I would like to discuss a digital marketing project."
};

describe("POST /api/v1/enquiries", () => {
  beforeEach(() => {
    mockedCreateEnquiry.mockReset();
  });

  it("submits a valid enquiry", async () => {
    mockedCreateEnquiry.mockResolvedValue({
      id: "test-enquiry-id",
      service: "DIGITAL_MARKETING",
      name: "Alex Morgan",
      email: "alex@example.com",
      phone: null,
      message: "I would like to discuss a digital marketing project.",
      status: "NEW",
      createdAt: new Date("2026-12-05T12:00:00.000Z")
    });

    const response = await request(app)
      .post("/api/v1/enquiries")
      .send(validEnquiry);

    expect(response.status).toBe(201);
    expect(response.body.success).toBe(true);
    expect(response.body.message).toBe("Enquiry submitted successfully");
    expect(response.body.data.id).toBe("test-enquiry-id");
  });

  it("rejects missing required fields", async () => {
    const response = await request(app)
      .post("/api/v1/enquiries")
      .send({ service: "DIGITAL_MARKETING", name: "" });

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
  });

  it("rejects an invalid email", async () => {
    const response = await request(app)
      .post("/api/v1/enquiries")
      .send({ ...validEnquiry, email: "not-an-email" });

    expect(response.status).toBe(400);
  });

  it("rejects an invalid service", async () => {
    const response = await request(app)
      .post("/api/v1/enquiries")
      .send({ ...validEnquiry, service: "UNKNOWN_SERVICE" });

    expect(response.status).toBe(400);
  });

  it("rejects excessively long input", async () => {
    const response = await request(app)
      .post("/api/v1/enquiries")
      .send({ ...validEnquiry, message: "x".repeat(5001) });

    expect(response.status).toBe(400);
  });

  it("rejects a populated honeypot field", async () => {
    const response = await request(app)
      .post("/api/v1/enquiries")
      .send({ ...validEnquiry, website: "spam.example" });

    expect(response.status).toBe(400);
  });

  it("returns a safe response when the database fails", async () => {
    mockedCreateEnquiry.mockRejectedValue(new Error("sensitive database detail"));

    const response = await request(app)
      .post("/api/v1/enquiries")
      .send(validEnquiry);

    expect(response.status).toBe(503);
    expect(response.body.success).toBe(false);
    expect(response.body.message).toBe("Enquiry service is temporarily unavailable");
    expect(JSON.stringify(response.body)).not.toContain("sensitive database detail");
  });

  it("returns a safe response for an unavailable database", async () => {
    mockedCreateEnquiry.mockRejectedValue(
      new HttpError(503, "Enquiry service is temporarily unavailable")
    );

    const response = await request(app)
      .post("/api/v1/enquiries")
      .send(validEnquiry);

    expect(response.status).toBe(503);
    expect(response.body.message).toBe("Enquiry service is temporarily unavailable");
  });
});
