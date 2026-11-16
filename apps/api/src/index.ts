import { createApp } from "./app";
import { env } from "./config/env";
import { logger } from "./lib/logger";
import { prisma } from "./lib/prisma";
import { recoverInterruptedImports } from "./modules/sync/importService";

const app = createApp();

const server = app.listen(env.PORT, () => {
  logger.info({ port: env.PORT, nodeEnv: env.NODE_ENV }, "inboxzero api listening");

  // Nothing can genuinely be RUNNING at boot, so clear the lie left by a crash.
  void recoverInterruptedImports()
    .then((count) => {
      if (count > 0) logger.warn({ count }, "marked interrupted imports as failed");
    })
    .catch((err) => logger.error({ err }, "boot recovery failed"));
});

let shuttingDown = false;

async function shutdown(signal: string, exitCode = 0): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;

  logger.info({ signal }, "shutting down");

  // Do not hang forever if a connection refuses to close.
  const force = setTimeout(() => {
    logger.warn("shutdown timed out, forcing exit");
    process.exit(1);
  }, 10_000);
  force.unref();

  server.close(async () => {
    await prisma.$disconnect().catch(() => undefined);
    clearTimeout(force);
    logger.info("shutdown complete");
    process.exit(exitCode);
  });
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

process.on("unhandledRejection", (reason) => {
  logger.fatal({ reason }, "unhandled rejection");
  void shutdown("unhandledRejection", 1);
});

process.on("uncaughtException", (err) => {
  logger.fatal({ err }, "uncaught exception");
  void shutdown("uncaughtException", 1);
});
