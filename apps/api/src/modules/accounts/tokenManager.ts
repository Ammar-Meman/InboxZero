import { prisma } from "../../lib/prisma";
import { decryptToken } from "../../lib/crypto";
import { env } from "../../config/env";
import { AppError } from "../../lib/errors";
import { logger } from "../../lib/logger";

type CachedToken = { token: string; expiresAt: number };

/** Access tokens live ~1 hour. Cached per account, refreshed 60 s early. */
const cache = new Map<string, CachedToken>();

/** Guarantees only one refresh per account at a time. */
const inFlight = new Map<string, Promise<CachedToken>>();

export function forgetAccessToken(accountId: string): void {
  cache.delete(accountId);
}

export async function getAccessToken(accountId: string): Promise<string> {
  const cached = cache.get(accountId);
  if (cached && cached.expiresAt > Date.now() + 60_000) {
    return cached.token;
  }

  const pending = inFlight.get(accountId);
  if (pending) return (await pending).token;

  const promise = refresh(accountId).finally(() => inFlight.delete(accountId));
  inFlight.set(accountId, promise);

  return (await promise).token;
}

async function refresh(accountId: string): Promise<CachedToken> {
  const account = await prisma.emailAccount.findUnique({ where: { id: accountId } });

  if (!account) throw new AppError(404, "NOT_FOUND", "Account not found");

  if (account.status !== "CONNECTED") {
    throw new AppError(409, "ACCOUNT_NEEDS_REAUTH", "This account must be reconnected");
  }

  const refreshToken = decryptToken(
    {
      ciphertext: account.encryptedRefreshToken,
      iv: account.iv,
      authTag: account.authTag,
    },
    account.id,
  );

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });

  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };

    if (body.error === "invalid_grant") {
      await prisma.emailAccount.update({
        where: { id: accountId },
        data: { status: "NEEDS_REAUTH", lastError: "invalid_grant" },
      });
      logger.warn({ accountId }, "refresh token rejected, account needs reauth");
      throw new AppError(409, "ACCOUNT_NEEDS_REAUTH", "Google rejected the stored token");
    }

    logger.error({ accountId, status: res.status, error: body.error }, "token refresh failed");
    throw new AppError(502, "PROVIDER_UNAVAILABLE", "Could not refresh the Google token");
  }

  const data = (await res.json()) as { access_token: string; expires_in: number };
  const entry: CachedToken = {
    token: data.access_token,
    expiresAt: Date.now() + data.expires_in * 1000,
  };

  cache.set(accountId, entry);
  return entry;
}
