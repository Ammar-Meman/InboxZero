import { randomBytes, randomUUID } from "node:crypto";
import { Router } from "express";
import { env } from "../../config/env";
import { prisma } from "../../lib/prisma";
import { encryptToken } from "../../lib/crypto";
import { AppError } from "../../lib/errors";
import { getProfile } from "../../lib/gmail";
import { logger } from "../../lib/logger";
import { authenticate, type AuthedRequest } from "../../middleware/auth";

export const accountsRouter = Router();

const GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.readonly";
const STATE_TTL_MS = 2 * 60 * 60 * 1000;

function queryString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

/* ------------------------------------------------------------------ */
/* 1. Start the consent flow. Authenticated: we know who is asking.    */
/* ------------------------------------------------------------------ */
accountsRouter.post("/accounts/google/connect", authenticate, async (req, res) => {
  const { id: userId } = (req as AuthedRequest).user;

  const state = randomBytes(32).toString("hex");
  await prisma.oAuthState.create({
    data: { state, userId, expiresAt: new Date(Date.now() + STATE_TTL_MS) },
  });

  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
  url.searchParams.set("redirect_uri", env.GOOGLE_REDIRECT_URI);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", GMAIL_SCOPE);
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "select_account consent");
  url.searchParams.set("include_granted_scopes", "true");
  url.searchParams.set("state", state);

  // URLSearchParams encodes a space as "+"; Google expects %20.
  res.json({ authorizationUrl: url.toString().replace(/\+/g, "%20") });
});

/* ------------------------------------------------------------------ */
/* 2. Google redirects here. No bearer token: `state` is the proof.    */
/* ------------------------------------------------------------------ */
accountsRouter.get("/accounts/google/callback", async (req, res) => {
  const fail = (reason: string) =>
    res.redirect(`${env.OAUTH_DONE_URL}?status=error&reason=${encodeURIComponent(reason)}`);

  const oauthError = queryString(req.query.error);
  const code = queryString(req.query.code);
  const state = queryString(req.query.state);

  if (oauthError) return fail(oauthError);
  if (!code || !state) return fail("missing_code_or_state");

  // Single use: consume the state atomically. A replay finds usedAt already set.
  const claimed = await prisma.oAuthState.updateMany({
    where: { state, usedAt: null, expiresAt: { gt: new Date() } },
    data: { usedAt: new Date() },
  });
  if (claimed.count !== 1) return fail("invalid_or_expired_state");

  const flow = await prisma.oAuthState.findUnique({ where: { state } });
  if (!flow) return fail("invalid_or_expired_state");

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: env.GOOGLE_REDIRECT_URI,
      grant_type: "authorization_code",
    }),
  });

  if (!tokenRes.ok) {
    const body = await tokenRes.text().catch(() => "");
    logger.error({ status: tokenRes.status, body: body.slice(0, 300) }, "token exchange failed");
    return fail("token_exchange_failed");
  }

  const tokens = (await tokenRes.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in: number;
  };

  const profileRes = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/profile", {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
  });
  if (!profileRes.ok) return fail("profile_fetch_failed");

  const profile = (await profileRes.json()) as { emailAddress: string; historyId: string };

  const existing = await prisma.emailAccount.findUnique({
    where: { userId_emailAddress: { userId: flow.userId, emailAddress: profile.emailAddress } },
  });

  // A re-consent without prompt=consent returns no refresh token. Never wipe the stored one.
  if (!tokens.refresh_token && !existing) return fail("no_refresh_token");

  const accountId = existing?.id ?? randomUUID();
  const encrypted = tokens.refresh_token ? encryptToken(tokens.refresh_token, accountId) : null;

  if (existing) {
    await prisma.emailAccount.update({
      where: { id: accountId },
      data: {
        status: "CONNECTED",
        historyId: profile.historyId,
        lastError: null,
        ...(encrypted
          ? {
              encryptedRefreshToken: encrypted.ciphertext,
              iv: encrypted.iv,
              authTag: encrypted.authTag,
            }
          : {}),
      },
    });
  } else {
    await prisma.emailAccount.create({
      data: {
        id: accountId,
        userId: flow.userId,
        emailAddress: profile.emailAddress,
        encryptedRefreshToken: encrypted!.ciphertext,
        iv: encrypted!.iv,
        authTag: encrypted!.authTag,
        historyId: profile.historyId,
        status: "CONNECTED",
      },
    });
  }

  logger.info({ accountId, email: profile.emailAddress }, "gmail account connected");
  return res.redirect(
    `${env.OAUTH_DONE_URL}?status=connected&email=${encodeURIComponent(profile.emailAddress)}`,
  );
});

/* ------------------------------------------------------------------ */
/* 3. Tiny landing page so Phase 2 works without a frontend.           */
/* ------------------------------------------------------------------ */
accountsRouter.get("/oauth/done", (req, res) => {
  const status = queryString(req.query.status) ?? "unknown";
  const email = queryString(req.query.email) ?? "";
  const reason = queryString(req.query.reason) ?? "";
  const ok = status === "connected";

  res.type("html").send(`<!doctype html>
<html><head><meta charset="utf-8"><title>InboxZero</title>
<style>
  body{font:16px/1.5 system-ui,sans-serif;display:grid;place-items:center;height:100vh;margin:0;background:#0f1115;color:#e7e9ee}
  .card{background:#181b22;padding:32px 40px;border-radius:12px;text-align:center;max-width:420px}
  .ok{color:#4ade80}.bad{color:#f87171}
  code{background:#232733;padding:2px 6px;border-radius:4px;font-size:13px}
  p{margin:6px 0}
</style></head><body><div class="card">
<h1 class="${ok ? "ok" : "bad"}">${ok ? "Connected" : "Not connected"}</h1>
${ok ? `<p>${email}</p><p>You can close this tab and return to the app.</p>` : `<p><code>${reason}</code></p>`}
</div></body></html>`);
});

/* ------------------------------------------------------------------ */
/* 4. List accounts. Never returns token fields.                       */
/* ------------------------------------------------------------------ */
accountsRouter.get("/accounts", authenticate, async (req, res) => {
  const { id: userId } = (req as AuthedRequest).user;

  const accounts = await prisma.emailAccount.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      emailAddress: true,
      status: true,
      lastSyncedAt: true,
      historyId: true,
      createdAt: true,
    },
  });

  res.json({ accounts });
});

/* ------------------------------------------------------------------ */
/* 5. Temporary: proves the stored token can be decrypted and used.    */
/* ------------------------------------------------------------------ */
accountsRouter.get("/accounts/:id/profile", authenticate, async (req, res) => {
  const { id: userId } = (req as AuthedRequest).user;
  const accountId = String(req.params.id);

  const account = await prisma.emailAccount.findFirst({ where: { id: accountId, userId } });
  if (!account) throw new AppError(404, "NOT_FOUND", "Account not found");

  const profile = await getProfile(account.id);
  res.json(profile);
});
