import express from "express";
import request from "supertest";
import { generateKeyPair, SignJWT, type CryptoKey } from "jose";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./services/auth/user.service.js", () => ({ resolveUser: vi.fn() }));
vi.mock("./services/auth/supabase-token.verifier.js", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("./services/auth/supabase-token.verifier.js")>();
  return { ...original, getAccessTokenVerifier: vi.fn() };
});

import { requireAuth, requireRole } from "./middleware/auth.middleware.js";
import { errorHandler } from "./middleware/error.middleware.js";
import { HttpError } from "./errors/http-error.js";
import { InvalidAccessTokenError } from "./services/auth/auth.types.js";
import {
  getAccessTokenVerifier,
  SupabaseTokenVerifier
} from "./services/auth/supabase-token.verifier.js";
import { resolveUser } from "./services/auth/user.service.js";

const SUPABASE_URL = "https://project.supabase.co";
const ISSUER = `${SUPABASE_URL}/auth/v1`;

let privateKey: CryptoKey;
let publicKey: CryptoKey;

beforeAll(async () => {
  ({ privateKey, publicKey } = await generateKeyPair("ES256"));
});

function signToken(
  claims: Record<string, unknown> = {},
  options: { issuer?: string; audience?: string; expiresIn?: string } = {}
) {
  return new SignJWT({ email: "student@example.com", ...claims })
    .setProtectedHeader({ alg: "ES256" })
    .setSubject("auth-user-1")
    .setIssuer(options.issuer ?? ISSUER)
    .setAudience(options.audience ?? "authenticated")
    .setIssuedAt()
    .setExpirationTime(options.expiresIn ?? "5m")
    .sign(privateKey);
}

function makeVerifier() {
  return new SupabaseTokenVerifier({
    supabaseUrl: `${SUPABASE_URL}/`,
    audience: "authenticated",
    keySource: async () => publicKey
  });
}

describe("SupabaseTokenVerifier", () => {
  it("accepts a valid token and returns the identity", async () => {
    await expect(makeVerifier().verify(await signToken())).resolves.toEqual({
      authUserId: "auth-user-1",
      email: "student@example.com"
    });
  });

  it("ignores role claims in the token", async () => {
    const identity = await makeVerifier().verify(await signToken({ role: "ADMIN" }));
    expect(identity).not.toHaveProperty("role");
  });

  it.each([
    ["wrong issuer", { issuer: "https://evil.example.com/auth/v1" }],
    ["wrong audience", { audience: "anon" }],
    ["expired", { expiresIn: "-1m" }]
  ])("rejects a token with %s", async (_label, options) => {
    await expect(makeVerifier().verify(await signToken({}, options))).rejects.toBeInstanceOf(
      InvalidAccessTokenError
    );
  });

  it("rejects anonymous sessions", async () => {
    await expect(
      makeVerifier().verify(await signToken({ is_anonymous: true }))
    ).rejects.toBeInstanceOf(InvalidAccessTokenError);
  });

  it("rejects tokens signed with a different key", async () => {
    const other = await generateKeyPair("ES256");
    const forged = await new SignJWT({})
      .setProtectedHeader({ alg: "ES256" })
      .setSubject("auth-user-1")
      .setIssuer(ISSUER)
      .setAudience("authenticated")
      .setExpirationTime("5m")
      .sign(other.privateKey);
    await expect(makeVerifier().verify(forged)).rejects.toBeInstanceOf(InvalidAccessTokenError);
  });

  it("rejects HS256 shared-secret tokens and garbage", async () => {
    const hs = await new SignJWT({})
      .setProtectedHeader({ alg: "HS256" })
      .setSubject("auth-user-1")
      .setIssuer(ISSUER)
      .setAudience("authenticated")
      .setExpirationTime("5m")
      .sign(new TextEncoder().encode("x".repeat(32)));
    await expect(makeVerifier().verify(hs)).rejects.toBeInstanceOf(InvalidAccessTokenError);
    await expect(makeVerifier().verify("not.a.jwt")).rejects.toBeInstanceOf(
      InvalidAccessTokenError
    );
  });
});

describe("requireAuth / requireRole", () => {
  const verify = vi.fn();
  const mockedGetVerifier = vi.mocked(getAccessTokenVerifier);
  const mockedResolveUser = vi.mocked(resolveUser);

  const app = express();
  app.get("/student", requireAuth, (_req, res) => {
    res.json({ user: res.locals.user });
  });
  app.get("/admin", requireAuth, requireRole("ADMIN"), (_req, res) => {
    res.json({ ok: true });
  });
  app.use(errorHandler);

  beforeEach(() => {
    verify.mockReset();
    mockedResolveUser.mockReset();
    mockedGetVerifier.mockReset();
    mockedGetVerifier.mockReturnValue({ verify });
  });

  it("fails closed when authentication is not configured", async () => {
    mockedGetVerifier.mockReturnValue(null);
    const response = await request(app).get("/student").set("Authorization", "Bearer abc");
    expect(response.status).toBe(503);
  });

  it("rejects requests without a bearer token", async () => {
    const response = await request(app).get("/student");
    expect(response.status).toBe(401);
    expect(response.headers["www-authenticate"]).toBe("Bearer");
    expect(verify).not.toHaveBeenCalled();
  });

  it("rejects malformed authorization headers", async () => {
    const response = await request(app).get("/student").set("Authorization", "Basic abc");
    expect(response.status).toBe(401);
  });

  it("rejects invalid tokens", async () => {
    verify.mockRejectedValue(new InvalidAccessTokenError());
    const response = await request(app).get("/student").set("Authorization", "Bearer bad");
    expect(response.status).toBe(401);
    expect(mockedResolveUser).not.toHaveBeenCalled();
  });

  it("attaches the database user for valid tokens", async () => {
    verify.mockResolvedValue({ authUserId: "auth-1", email: null });
    mockedResolveUser.mockResolvedValue({ id: "user-1", authUserId: "auth-1", role: "STUDENT" });
    const response = await request(app).get("/student").set("Authorization", "Bearer good");
    expect(response.status).toBe(200);
    expect(response.body.user).toEqual({ id: "user-1", authUserId: "auth-1", role: "STUDENT" });
  });

  it("forbids students from admin routes", async () => {
    verify.mockResolvedValue({ authUserId: "auth-1", email: null });
    mockedResolveUser.mockResolvedValue({ id: "user-1", authUserId: "auth-1", role: "STUDENT" });
    const response = await request(app).get("/admin").set("Authorization", "Bearer good");
    expect(response.status).toBe(403);
  });

  it("allows administrators on admin routes", async () => {
    verify.mockResolvedValue({ authUserId: "auth-2", email: null });
    mockedResolveUser.mockResolvedValue({ id: "user-2", authUserId: "auth-2", role: "ADMIN" });
    const response = await request(app).get("/admin").set("Authorization", "Bearer good");
    expect(response.status).toBe(200);
  });

  it("returns 503 when the user store is unavailable", async () => {
    verify.mockResolvedValue({ authUserId: "auth-1", email: null });
    mockedResolveUser.mockRejectedValue(new HttpError(503, "Service is temporarily unavailable"));
    const response = await request(app).get("/student").set("Authorization", "Bearer good");
    expect(response.status).toBe(503);
  });
});
