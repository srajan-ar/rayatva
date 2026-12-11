import "express";
import type { AuthenticatedUser } from "../services/auth/auth.types.js";

declare global {
  namespace Express {
    interface Locals {
      requestId?: string;
      user?: AuthenticatedUser;
    }
  }
}

export {};
