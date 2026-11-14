import { Router } from "express";
import { prisma } from "../../lib/prisma";
import { logger } from "../../lib/logger";

export const healthRouter = Router();

/** Liveness: is the process alive? Never touches the database. */
healthRouter.get("/health", (_req, res) => {
  res.json({ status: "ok", uptime: Math.round(process.uptime()) });
});

/** Readiness: can we actually serve traffic (is Postgres reachable)? */
healthRouter.get("/health/ready", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: "ready" });
  } catch (err) {
    logger.warn({ err }, "readiness check failed");
    res.status(503).json({ status: "db_down" });
  }
});
