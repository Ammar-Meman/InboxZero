import { forgetAccessToken, getAccessToken } from "../modules/accounts/tokenManager";
import { AppError } from "./errors";
import { logger } from "./logger";

const GMAIL_BASE = "https://gmail.googleapis.com/gmail/v1/users/me";

/**
 * Every Gmail call goes through here so there is exactly one place that knows
 * about auth headers, the 401 retry and the error shape.
 */
export async function gmailFetch<T>(
  accountId: string,
  path: string,
  query?: Record<string, string | string[] | undefined>,
): Promise<T> {
  const url = new URL(GMAIL_BASE + path);

  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined) continue;
      if (Array.isArray(value)) {
        for (const item of value) url.searchParams.append(key, item);
      } else {
        url.searchParams.set(key, value);
      }
    }
  }

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const token = await getAccessToken(accountId);
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });

    // Token might have been revoked between cache and use: drop it and retry once.
    if (res.status === 401 && attempt === 0) {
      forgetAccessToken(accountId);
      continue;
    }

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      logger.warn(
        { accountId, path, status: res.status, body: body.slice(0, 200) },
        "gmail request failed",
      );
      throw new AppError(502, "GMAIL_ERROR", `Gmail returned ${res.status}`);
    }

    return (await res.json()) as T;
  }

  throw new AppError(401, "UNAUTHORIZED", "Gmail rejected the access token");
}

export type GmailProfile = {
  emailAddress: string;
  messagesTotal: number;
  threadsTotal: number;
  historyId: string;
};

export function getProfile(accountId: string): Promise<GmailProfile> {
  return gmailFetch<GmailProfile>(accountId, "/profile");
}

export type GmailMessageRef = { id: string; threadId: string };

export type GmailListResponse = {
  messages?: GmailMessageRef[];
  nextPageToken?: string;
  resultSizeEstimate?: number;
};

/** Lists message ids only. One page is 500 ids for 5 quota units. */
export function listMessages(
  accountId: string,
  params: { query: string; pageToken?: string; maxResults?: number },
): Promise<GmailListResponse> {
  return gmailFetch<GmailListResponse>(accountId, "/messages", {
    labelIds: "INBOX",
    q: params.query,
    maxResults: String(params.maxResults ?? 500),
    pageToken: params.pageToken,
    fields: "nextPageToken,resultSizeEstimate,messages/id,messages/threadId",
  });
}

export type GmailMessage = {
  id: string;
  threadId: string;
  labelIds?: string[];
  snippet?: string;
  internalDate?: string;
  payload?: { headers?: { name: string; value: string }[] };
};

/**
 * Reads one message's headers. Costs 20 quota units, which is why the importer
 * throttles: 300 requests per minute per account is the hard ceiling.
 */
export function getMessage(accountId: string, messageId: string): Promise<GmailMessage> {
  return gmailFetch<GmailMessage>(accountId, `/messages/${encodeURIComponent(messageId)}`, {
    format: "metadata",
    metadataHeaders: ["From", "To", "Subject", "List-Unsubscribe", "List-Id"],
    fields: "id,threadId,labelIds,snippet,internalDate,payload/headers",
  });
}
