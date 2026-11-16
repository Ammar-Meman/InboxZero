import { prisma } from "../../lib/prisma";
import { getMessage, getProfile, listMessages } from "../../lib/gmail";
import { normalizeMessage } from "./normalize";
import { logger } from "../../lib/logger";
import { AppError } from "../../lib/errors";

/** 20 quota units per message, 6000 per minute per account => 300/minute ceiling. */
const CHUNK_SIZE = 150;
const CHUNK_PAUSE_MS = 30_000;
const CONCURRENCY = 5;
const WINDOW_DAYS = 7;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Runs `fn` over items with at most `limit` in flight, preserving order. */
async function pool<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;

  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await fn(items[index] as T);
    }
  });

  await Promise.all(workers);
  return results;
}

async function collectMessageIds(accountId: string): Promise<string[]> {
  const ids: string[] = [];
  let pageToken: string | undefined;

  do {
    const page = await listMessages(accountId, {
      query: `newer_than:${WINDOW_DAYS}d`,
      pageToken,
      maxResults: 500,
    });

    for (const message of page.messages ?? []) ids.push(message.id);
    pageToken = page.nextPageToken;
  } while (pageToken);

  return ids;
}

export type ImportResult = { processed: number; failed: number };

export async function importAccount(accountId: string): Promise<ImportResult> {
  const account = await prisma.emailAccount.findUnique({ where: { id: accountId } });
  if (!account) throw new AppError(404, "NOT_FOUND", "Account not found");
  if (account.status !== "CONNECTED") {
    throw new AppError(409, "ACCOUNT_NEEDS_REAUTH", "Reconnect this account first");
  }

  // Atomic claim: only one import can run per account.
  const claimed = await prisma.emailAccount.updateMany({
    where: { id: accountId, syncStatus: { not: "RUNNING" } },
    data: { syncStatus: "RUNNING", syncProcessed: 0, syncTotal: 0, syncError: null },
  });
  if (claimed.count === 0) {
    throw new AppError(409, "SYNC_ALREADY_RUNNING", "An import is already running");
  }

  let processed = 0;
  let failed = 0;

  try {
    // Capture the live cursor before listing, so mail arriving during the import
    // can be reconciled later.
    const profile = await getProfile(accountId);
    const ids = await collectMessageIds(accountId);

    await prisma.emailAccount.update({
      where: { id: accountId },
      data: { syncTotal: ids.length },
    });

    const ctx = { userId: account.userId, accountId, accountEmail: account.emailAddress };

    for (let start = 0; start < ids.length; start += CHUNK_SIZE) {
      const chunk = ids.slice(start, start + CHUNK_SIZE);

      const rows = await pool(chunk, CONCURRENCY, async (id) => {
        try {
          const message = await getMessage(accountId, id);
          return normalizeMessage(message, ctx);
        } catch (err) {
          failed += 1;
          logger.warn({ accountId, id, err }, "message fetch failed");
          return null;
        }
      });

      const good = rows.filter((row): row is NonNullable<typeof row> => row !== null);
      if (good.length > 0) {
        await prisma.email.createMany({ data: good, skipDuplicates: true });
      }

      processed += chunk.length;
      await prisma.emailAccount.update({
        where: { id: accountId },
        data: { syncProcessed: processed },
      });

      const isLastChunk = start + CHUNK_SIZE >= ids.length;
      if (!isLastChunk) await sleep(CHUNK_PAUSE_MS);
    }

    await prisma.emailAccount.update({
      where: { id: accountId },
      data: {
        syncStatus: "COMPLETED",
        historyId: profile.historyId,
        lastSyncedAt: new Date(),
        syncError: failed > 0 ? `${failed} message(s) could not be read` : null,
      },
    });

    logger.info({ accountId, processed, failed }, "import finished");
    return { processed, failed };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await prisma.emailAccount.update({
      where: { id: accountId },
      data: { syncStatus: "FAILED", syncError: message.slice(0, 500) },
    });
    logger.error({ accountId, err }, "import failed");
    throw err;
  }
}

/** A crash leaves rows saying RUNNING. On boot, nothing can actually be running. */
export async function recoverInterruptedImports(): Promise<number> {
  const result = await prisma.emailAccount.updateMany({
    where: { syncStatus: "RUNNING" },
    data: { syncStatus: "FAILED", syncError: "interrupted by restart" },
  });
  return result.count;
}
