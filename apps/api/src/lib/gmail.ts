import { forgetAccessToken, getAccessToken } from "../modules/accounts/tokenManager";
import { AppError } from "./errors";
import { logger } from "./logger";

const GMAIL_BASE = "https://gmail.googleapis.com/gmail/v1/users/me";

/**
 * Every Gmail call goes through here so there is exactly one place that knows
 * about auth headers, the 401 retry and error shape.
 *
 * The HTTP status is attached to the error details so callers can react to
 * specific codes - notably 404 from history.list, which means "cursor too old".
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
      throw new AppError(502, "GMAIL_ERROR", `Gmail returned ${res.status}`, {
        status: res.status,
      });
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

export function getMessage(accountId: string, messageId: string): Promise<GmailMessage> {
  return gmailFetch<GmailMessage>(accountId, `/messages/${encodeURIComponent(messageId)}`, {
    format: "metadata",
    metadataHeaders: ["From", "To", "Subject", "List-Unsubscribe", "List-Id"],
    fields: "id,threadId,labelIds,snippet,internalDate,payload/headers",
  });
}

/* ------------------------------------------------------------------ */
/* History: "what changed since bookmark X?"                           */
/* ------------------------------------------------------------------ */

export type HistoryMessage = { id: string; threadId?: string; labelIds?: string[] };

export type HistoryEntry = {
  id: string;
  messages?: HistoryMessage[];
  messagesAdded?: { message: HistoryMessage }[];
  messagesDeleted?: { message: HistoryMessage }[];
  labelsAdded?: { message: HistoryMessage; labelIds?: string[] }[];
  labelsRemoved?: { message: HistoryMessage; labelIds?: string[] }[];
};

export type HistoryResponse = {
  history?: HistoryEntry[];
  nextPageToken?: string;
  historyId?: string;
};

export function listHistory(
  accountId: string,
  params: { startHistoryId: string; pageToken?: string },
): Promise<HistoryResponse> {
  return gmailFetch<HistoryResponse>(accountId, "/history", {
    startHistoryId: params.startHistoryId,
    labelId: "INBOX",
    historyTypes: ["messageAdded", "messageDeleted", "labelAdded", "labelRemoved"],
    pageToken: params.pageToken,
    fields: [
      "history/messages/id",
      "history/messages/threadId",
      "history/messages/labelIds",
      "history/messagesAdded/message/id",
      "history/messagesAdded/message/threadId",
      "history/messagesAdded/message/labelIds",
      "history/messagesDeleted/message/id",
      "history/labelsAdded/message/id",
      "history/labelsAdded/message/labelIds",
      "history/labelsRemoved/message/id",
      "history/labelsRemoved/message/labelIds",
      "nextPageToken",
      "historyId",
    ].join(","),
  });
}

/** Asks Gmail to notify our Pub/Sub topic when the inbox changes. Expires in <= 7 days. */
export async function watchInbox(
  accountId: string,
  topicName: string,
): Promise<{ historyId?: string; expiration?: string }> {
  const token = await getAccessToken(accountId);

  const res = await fetch(`${GMAIL_BASE}/watch`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ topicName, labelIds: ["INBOX"] }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    logger.warn({ accountId, status: res.status, body: body.slice(0, 300) }, "watch failed");
    throw new AppError(502, "GMAIL_ERROR", `Watch failed: ${res.status}`, {
      status: res.status,
    });
  }

  return (await res.json()) as { historyId?: string; expiration?: string };
}
