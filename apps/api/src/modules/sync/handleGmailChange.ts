import { prisma } from "../../lib/prisma";
import { getMessage, getProfile, listHistory } from "../../lib/gmail";
import { normalizeMessage } from "./normalize";
import { AppError } from "../../lib/errors";
import { logger } from "../../lib/logger";
import { sendAlertForEmail } from "../notifications/notifier";

export type ChangeResult = {
  added: number;
  updated: number;
  deleted: number;
  expired: boolean;
};

const ZERO: ChangeResult = { added: 0, updated: 0, deleted: 0, expired: false };

/** One run per account. Two runs would fight over the same cursor. */
const inFlight = new Map<string, Promise<ChangeResult>>();

export function handleGmailChange(accountId: string): Promise<ChangeResult> {
  const existing = inFlight.get(accountId);
  if (existing) return existing;

  const task = run(accountId).finally(() => inFlight.delete(accountId));
  inFlight.set(accountId, task);
  return task;
}

async function run(accountId: string): Promise<ChangeResult> {
  const account = await prisma.emailAccount.findUnique({ where: { id: accountId } });

  if (!account || account.status !== "CONNECTED") return ZERO;
  if (!account.historyId) {
    logger.warn({ accountId }, "no history cursor yet; run an import first");
    return ZERO;
  }

  const added = new Set<string>();
  const deleted = new Set<string>();
  const touched = new Set<string>();

  let pageToken: string | undefined;
  let latestHistoryId = account.historyId;

  try {
    do {
      const page = await listHistory(accountId, {
        startHistoryId: account.historyId,
        pageToken,
      });

      for (const entry of page.history ?? []) {
        for (const item of entry.messagesAdded ?? []) added.add(item.message.id);
        for (const item of entry.messagesDeleted ?? []) deleted.add(item.message.id);
        for (const item of entry.labelsAdded ?? []) touched.add(item.message.id);
        for (const item of entry.labelsRemoved ?? []) touched.add(item.message.id);
      }

      if (page.historyId) latestHistoryId = page.historyId;
      pageToken = page.nextPageToken;
    } while (pageToken);
  } catch (err) {
    // 404 means the cursor is older than Gmail keeps. Recover by resyncing from now.
    const status = (err as AppError).details as { status?: number } | undefined;
    if (err instanceof AppError && status?.status === 404) {
      const profile = await getProfile(accountId);
      await prisma.emailAccount.update({
        where: { id: accountId },
        data: { historyId: profile.historyId, lastError: "history cursor expired; resynced" },
      });
      logger.warn({ accountId }, "history cursor expired, cursor reset");
      return { ...ZERO, expired: true };
    }
    throw err;
  }

  // A message that left the INBOX (deleted, archived, trashed) should disappear.
  let deletedCount = 0;
  for (const providerId of deleted) {
    const result = await prisma.email.updateMany({
      where: { accountId, providerMessageId: providerId, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    deletedCount += result.count;
  }

  // Read/unread and label changes.
  let updatedCount = 0;
  let touchedBudget = 50;
  for (const providerId of touched) {
    if (deleted.has(providerId) || touchedBudget <= 0) continue;
    touchedBudget -= 1;
    try {
      const message = await getMessage(accountId, providerId);
      const labels = message.labelIds ?? [];
      const result = await prisma.email.updateMany({
        where: { accountId, providerMessageId: providerId },
        data: { isRead: !labels.includes("UNREAD"), labelIds: labels },
      });
      updatedCount += result.count;
    } catch (err) {
      logger.warn({ accountId, providerId, err }, "label refresh failed");
    }
  }

  // New mail.
  const ctx = { userId: account.userId, accountId, accountEmail: account.emailAddress };
  let addedCount = 0;

  for (const providerId of added) {
    try {
      const message = await getMessage(accountId, providerId);
      const row = normalizeMessage(message, ctx);
      const created = await prisma.email.create({ data: row });
      addedCount += 1;

      // Only alert from here - never from the backfill importer.
      const outcome = await sendAlertForEmail(created.id);
      if (outcome !== "skipped") logger.info({ emailId: created.id, outcome }, "alert decision");
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code === "P2002") continue; // already stored
      logger.warn({ accountId, providerId, err }, "new message failed");
    }
  }

  await prisma.emailAccount.update({
    where: { id: accountId },
    data: { historyId: latestHistoryId, lastSyncedAt: new Date() },
  });

  return { added: addedCount, updated: updatedCount, deleted: deletedCount, expired: false };
}
