import app from "./app.js";
import { env } from "./config/env.js";
import { disconnectPrisma } from "./database/prisma.js";

const server = app.listen(env.PORT, () => {
  console.log(`RAYATVA API running in ${env.NODE_ENV} mode on port ${env.PORT}`);
});

server.on("error", (error) => {
  const code = "code" in error ? String(error.code) : undefined;
  console.error(code ? `Server failed to start: ${code}` : "Server failed to start");
  process.exit(1);
});

let shuttingDown = false;

function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;

  console.log(`${signal} received. Shutting down server...`);

  const forceExitTimer = setTimeout(() => {
    console.error("Forced shutdown after timeout.");
    process.exit(1);
  }, 10_000);
  forceExitTimer.unref();

  server.close(async (error) => {
    clearTimeout(forceExitTimer);

    if (error) {
      console.error("Error during server shutdown:", error);
    }

    try {
      await disconnectPrisma();
    } catch (disconnectError) {
      console.error("Error disconnecting Prisma:", disconnectError);
    }

    if (error) {
      process.exit(1);
    }

    console.log("Server closed successfully.");
    process.exit(0);
  });
}

process.once("SIGTERM", () => shutdown("SIGTERM"));
process.once("SIGINT", () => shutdown("SIGINT"));
