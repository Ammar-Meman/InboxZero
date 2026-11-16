import { classify, isNoReplySender } from "../classification/classifier";
import type { GmailMessage } from "../../lib/gmail";
import type { Prisma } from "@prisma/client";

function header(message: GmailMessage, name: string): string | undefined {
  const headers = message.payload?.headers ?? [];
  const found = headers.find((h) => h.name.toLowerCase() === name.toLowerCase());
  return found?.value;
}

/** "Ammar <ammar@x.com>" or "ammar@x.com" -> parts. */
export function parseFrom(raw: string): { name: string | null; address: string; domain: string } {
  const angled = raw.match(/^(.*)<([^>]+)>\s*$/);
  const address = (angled?.[2] ?? raw).trim().toLowerCase();
  const namePart = angled?.[1]?.trim().replace(/^"|"$/g, "") ?? "";
  const domain = address.includes("@") ? address.split("@")[1] ?? "" : "";

  return { name: namePart.length > 0 ? namePart : null, address, domain };
}

export type NormalizeContext = {
  userId: string;
  accountId: string;
  accountEmail: string;
};

export function normalizeMessage(
  message: GmailMessage,
  ctx: NormalizeContext,
): Prisma.EmailCreateManyInput {
  const from = parseFrom(header(message, "From") ?? "");
  const to = (header(message, "To") ?? "").toLowerCase();
  const subject = header(message, "Subject") ?? "(no subject)";
  const snippet = message.snippet ?? "";

  const labels = message.labelIds ?? [];
  const hasListHeaders = Boolean(header(message, "List-Unsubscribe") || header(message, "List-Id"));
  const isDirectRecipient = to.includes(ctx.accountEmail.toLowerCase());

  const classification = classify({
    isDirectRecipient,
    hasListHeaders,
    isNoReplySender: isNoReplySender(from.address),
    hasGmailImportant: labels.includes("IMPORTANT"),
    hasGmailPromotions: labels.includes("CATEGORY_PROMOTIONS"),
    subjectAndSnippet: `${subject}\n${snippet}`,
  });

  return {
    userId: ctx.userId,
    accountId: ctx.accountId,
    providerMessageId: message.id,
    threadId: message.threadId,
    senderName: from.name,
    senderAddress: from.address,
    senderDomain: from.domain,
    subject,
    snippet: snippet.slice(0, 300),
    labelIds: labels,
    isRead: !labels.includes("UNREAD"),
    isDirectRecipient,
    hasListHeaders,
    receivedAt: message.internalDate ? new Date(Number(message.internalDate)) : new Date(),
    category: classification.category,
    displayCategory: classification.category,
    priorityScore: classification.priorityScore,
    reason: classification.reason as unknown as Prisma.InputJsonValue,
    classificationVersion: classification.reason.version,
  };
}
