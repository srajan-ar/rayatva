import { Router } from "express";
import { checkDatabaseConnection } from "../database/prisma.js";

const router = Router();

router.get("/", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "RAYATVA API is running",
    data: {
      service: "rayatva-backend",
      status: "healthy",
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
      environment: process.env.NODE_ENV || "development"
    }
  });
});

router.get("/ready", async (_req, res) => {
  try {
    const databaseReady = await checkDatabaseConnection();

    res.status(databaseReady ? 200 : 503).json({
      success: databaseReady,
      message: databaseReady
        ? "RAYATVA API is ready"
        : "Database is not configured or unavailable",
      data: {
        service: "rayatva-backend",
        status: databaseReady ? "ready" : "not_ready",
        database: databaseReady ? "healthy" : "unhealthy",
        timestamp: new Date().toISOString()
      }
    });
  } catch {
    res.status(503).json({
      success: false,
      message: "Database is unavailable",
      data: {
        service: "rayatva-backend",
        status: "not_ready",
        database: "unhealthy",
        timestamp: new Date().toISOString()
      }
    });
  }
});

export default router;
