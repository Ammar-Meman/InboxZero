import dns from "node:dns";
dns.setDefaultResultOrder("ipv4first");

import { createApp } from "./app";
import { env } from "./config/env";
import { logger } from "./lib/logger";
import { prisma } from "./lib/prisma";
import { recoverInterruptedImports } from "./modules/sync/importService";
import { handleGmailChange } from "./modules/sync/handleGmailChange";

const app = createApp();

const server = app.listen(env.PORT, () => {
  logger.info({ port: env.PORT, nodeEnv: env.NODE_ENV }, "inboxzero api listening");

  // Nothing can genuinely be RUNNING at boot, so clear the lie left by a crash.
  void recoverInterruptedImports()
    .then((count) => {
      if (count > 0) logger.warn({ count }, "marked interrupted imports as failed");
    })
    .catch((err) => logger.error({ err }, "boot recovery failed"));

  // When Pub/Sub is configured, Gmail pushes changes to /gmail/webhook in real time.
  // Otherwise fall back to polling every 20 seconds (useful for local development).
  if (env.PUBSUB_TOPIC) {
    logger.info({ topic: env.PUBSUB_TOPIC }, "Pub/Sub configured — polling disabled");
  } else {
    logger.info("No PUBSUB_TOPIC — falling back to 20s polling");
    const pollInterval = setInterval(async () => {
      try {
        const accounts = await prisma.emailAccount.findMany({
          where: { status: "CONNECTED" },
          select: { id: true },
        });
        for (const account of accounts) {
          await handleGmailChange(account.id).catch(() => undefined);
        }
      } catch {
        // ignore
      }
    }, 20_000);
    pollInterval.unref();
  }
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
