import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./database/prisma.js", async () => {
  const { HttpError } = await import("./errors/http-error.js");
  const getPrismaClient = vi.fn();
  return {
    getPrismaClient,
    requirePrismaClient: () => {
      const client = getPrismaClient();
      if (!client) throw new HttpError(503, "Service is temporarily unavailable");
      return client;
    }
  };
});

import { getPrismaClient } from "./database/prisma.js";
import { resolveUser } from "./services/auth/user.service.js";

const user = { id: "u1", authUserId: "auth-1", role: "STUDENT", email: "a@example.com" };
const db = {
  user: { findUnique: vi.fn(), findUniqueOrThrow: vi.fn(), create: vi.fn(), update: vi.fn() }
};

beforeEach(() => {
  Object.values(db.user).forEach((fn) => fn.mockReset());
  vi.mocked(getPrismaClient).mockReturnValue(db as never);
});

describe("resolveUser", () => {
  it("creates a STUDENT on first sign-in without setting a role", async () => {
    db.user.findUnique.mockResolvedValue(null);
    db.user.create.mockResolvedValue(user);
    await expect(resolveUser({ authUserId: "auth-1", email: "a@example.com" })).resolves.toEqual({
      id: "u1",
      authUserId: "auth-1",
      role: "STUDENT"
    });
    expect(db.user.create.mock.calls[0][0].data).toEqual({
      authUserId: "auth-1",
      email: "a@example.com"
    });
  });

  it("returns existing users without writing when nothing changed", async () => {
    db.user.findUnique.mockResolvedValue({ ...user, role: "ADMIN" });
    await expect(
      resolveUser({ authUserId: "auth-1", email: "a@example.com" })
    ).resolves.toMatchObject({
      role: "ADMIN"
    });
    expect(db.user.create).not.toHaveBeenCalled();
    expect(db.user.update).not.toHaveBeenCalled();
  });

  it("updates a changed email but never the role", async () => {
    db.user.findUnique.mockResolvedValue(user);
    db.user.update.mockResolvedValue({ ...user, email: "new@example.com" });
    await resolveUser({ authUserId: "auth-1", email: "new@example.com" });
    expect(db.user.update.mock.calls[0][0].data).toEqual({ email: "new@example.com" });
  });

  it("handles a concurrent first sign-in", async () => {
    db.user.findUnique.mockResolvedValue(null);
    db.user.create.mockRejectedValue(Object.assign(new Error("dup"), { code: "P2002" }));
    db.user.findUniqueOrThrow.mockResolvedValue(user);
    await expect(resolveUser({ authUserId: "auth-1", email: null })).resolves.toMatchObject({
      id: "u1"
    });
  });

  it("maps database failures to 503", async () => {
    db.user.findUnique.mockRejectedValue(Object.assign(new Error("down"), { code: "P1001" }));
    await expect(resolveUser({ authUserId: "auth-1", email: null })).rejects.toMatchObject({
      statusCode: 503
    });
  });
});
