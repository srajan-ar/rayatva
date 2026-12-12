import { Writable } from "node:stream";
import express from "express";
import { pinoHttp } from "pino-http";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { httpLoggerOptions } from "./config/logger.js";

describe("HTTP logging", () => {
  it("redacts bearer tokens, cookies and webhook signatures", async () => {
    const lines: string[] = [];
    const sink = new Writable({
      write(chunk, _encoding, callback) {
        lines.push(chunk.toString());
        callback();
      }
    });
    const app = express();
    // Same options the app uses, so this tests the real configuration.
    app.use(pinoHttp(httpLoggerOptions, sink));
    app.get("/x", (_req, res) => {
      res.json({ ok: true });
    });

    await request(app)
      .get("/x")
      .set("Authorization", "Bearer secret-access-token")
      .set("Cookie", "sb-session=secret-cookie")
      .set("Webhook-Signature", "time=1,sig1=secret-signature");

    const output = lines.join("\n");
    expect(output).toContain("[redacted]");
    expect(output).not.toContain("secret-access-token");
    expect(output).not.toContain("secret-cookie");
    expect(output).not.toContain("secret-signature");
  });
});
