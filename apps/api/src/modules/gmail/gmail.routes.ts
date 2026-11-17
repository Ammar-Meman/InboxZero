import { Router } from "express";
import { prisma } from "../../lib/prisma";
import { env } from "../../config/env";
import { AppError } from "../../lib/errors";
import { logger } from "../../lib/logger";
import { watchInbox } from "../../lib/gmail";
import { authenticate, type AuthedRequest } from "../../middleware/auth";
import { handleGmailChange } from "../sync/handleGmailChange";

export const gmailRouter = Router();

const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;

/* ------------------------------------------------------------------ */
/* Pub/Sub push endpoint.                                              */
/* Answer 200 immediately, then work - a slow reply makes Pub/Sub retry. */
/* ------------------------------------------------------------------ */
gmailRouter.post("/gmail/webhook", (req, res) => {
  const token = typeof req.query.token === "string" ? req.query.token : "";

  if (!env.WEBHOOK_SECRET || token !== env.WEBHOOK_SECRET) {
    res.status(403).json({ error: { code: "FORBIDDEN", message: "bad webhook token" } });
    return;
  }

  res.status(200).json({ ok: true });

  try {
    const body = req.body as { message?: { data?: string } };
    const raw = body.message?.data;
    if (!raw) return;

    const decoded = JSON.parse(Buffer.from(raw, "base64").toString("utf8")) as {
      emailAddress?: string;
      historyId?: string;
    };
    if (!decoded.emailAddress) return;

    void prisma.emailAccount
      .findFirst({ where: { emailAddress: decoded.emailAddress } })
      .then((account) => {
        if (!account) {
          logger.warn({ email: decoded.emailAddress }, "pubsub for unknown account");
          return;
        }
        return handleGmailChange(account.id);
      })
      .catch((err) => logger.error({ err }, "webhook handling failed"));
  } catch (err) {
    logger.error({ err }, "webhook decode failed");
  }
});

/* ------------------------------------------------------------------ */
/* Safety net: run the change handler and renew the watch.             */
/* Pub/Sub is the trigger; this repairs anything it missed.            */
/* ------------------------------------------------------------------ */
gmailRouter.post("/gmail/catch-up", async (req, res) => {
  const secret = req.header("x-cron-secret");
  if (!env.CRON_SECRET || secret !== env.CRON_SECRET) {
    throw new AppError(401, "UNAUTHORIZED", "Bad cron secret");
  }

  const accounts = await prisma.emailAccount.findMany({ where: { status: "CONNECTED" } });
  let added = 0;
  let renewed = 0;
  let expired = 0;

  for (const account of accounts) {
    try {
      const result = await handleGmailChange(account.id);
      added += result.added;
      if (result.expired) expired += 1;
    } catch (err) {
      logger.error({ accountId: account.id, err }, "catch-up failed");
    }

    const needsWatch =
      !account.watchExpiration ||
      account.watchExpiration.getTime() - Date.now() < THREE_DAYS_MS;

    if (needsWatch && env.PUBSUB_TOPIC) {
      try {
        const watch = await watchInbox(account.id, env.PUBSUB_TOPIC);
        await prisma.emailAccount.update({
          where: { id: account.id },
          data: {
            watchExpiration: watch.expiration ? new Date(Number(watch.expiration)) : null,
          },
        });
        renewed += 1;
      } catch (err) {
        logger.error({ accountId: account.id, err }, "watch renewal failed");
      }
    }
  }

  res.json({ accounts: accounts.length, added, renewed, expired });
});

/* ------------------------------------------------------------------ */
/* Start or renew the watch manually.                                  */
/* ------------------------------------------------------------------ */
gmailRouter.post("/accounts/:id/watch", authenticate, async (req, res) => {
  const { id: userId } = (req as AuthedRequest).user;
  const accountId = String(req.params.id);

  const account = await prisma.emailAccount.findFirst({ where: { id: accountId, userId } });
  if (!account) throw new AppError(404, "NOT_FOUND", "Account not found");
  if (!env.PUBSUB_TOPIC) {
    throw new AppError(400, "PUBSUB_NOT_CONFIGURED", "PUBSUB_TOPIC is not set");
  }

  const watch = await watchInbox(accountId, env.PUBSUB_TOPIC);
  const expiration = watch.expiration ? new Date(Number(watch.expiration)) : null;

  await prisma.emailAccount.update({
    where: { id: accountId },
    data: { watchExpiration: expiration, ...(watch.historyId ? { historyId: watch.historyId } : {}) },
  });

  res.json({ expiration, historyId: watch.historyId ?? null });
});
