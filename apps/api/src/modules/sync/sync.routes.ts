import { Router } from "express";
import { prisma } from "../../lib/prisma";
import { AppError } from "../../lib/errors";
import { logger } from "../../lib/logger";
import { authenticate, type AuthedRequest } from "../../middleware/auth";
import { importAccount } from "./importService";

export const syncRouter = Router();

/** 202 immediately; the work continues in the background. */
syncRouter.post("/accounts/:id/sync", authenticate, async (req, res) => {
  const { id: userId } = (req as AuthedRequest).user;
  const accountId = String(req.params.id);

  const account = await prisma.emailAccount.findFirst({ where: { id: accountId, userId } });
  if (!account) throw new AppError(404, "NOT_FOUND", "Account not found");
  if (account.syncStatus === "RUNNING") {
    throw new AppError(409, "SYNC_ALREADY_RUNNING", "An import is already running");
  }

  // Fire and forget: never make the HTTP request wait for Gmail.
  void importAccount(accountId).catch((err) => {
    logger.error({ accountId, err }, "background import failed");
  });

  res.status(202).json({ status: "started", accountId });
});

syncRouter.get("/accounts/:id/sync/status", authenticate, async (req, res) => {
  const { id: userId } = (req as AuthedRequest).user;
  const accountId = String(req.params.id);

  const account = await prisma.emailAccount.findFirst({
    where: { id: accountId, userId },
    select: {
      id: true,
      emailAddress: true,
      syncStatus: true,
      syncProcessed: true,
      syncTotal: true,
      syncError: true,
      lastSyncedAt: true,
    },
  });

  if (!account) throw new AppError(404, "NOT_FOUND", "Account not found");
  res.json(account);
});
