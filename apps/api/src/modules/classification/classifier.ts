import type { Category } from "@prisma/client";

export type Signals = {
  isDirectRecipient: boolean;
  hasListHeaders: boolean;
  isNoReplySender: boolean;
  hasGmailImportant: boolean;
  hasGmailPromotions: boolean;
  subjectAndSnippet: string;
};

export type MatchedSignal = { signal: string; points: number };

export type ClassificationReason = {
  version: string;
  score: number;
  matched: MatchedSignal[];
  override?: string;
};

export type Classification = {
  category: Category;
  priorityScore: number;
  reason: ClassificationReason;
};

const VERSION = "1.0.0";

/** Money, security and account events. These must never be treated as bulk noise. */
const TRANSACTIONAL = [
  /verification code/i,
  /\botp\b/i,
  /one[- ]time (code|password)/i,
  /security alert/i,
  /suspicious/i,
  /payment failed/i,
  /payment due/i,
  /password reset/i,
  /login attempt/i,
  /transaction/i,
];

const ACTION = [
  /\binvoice\b/i,
  /\bdeadline\b/i,
  /\binterview\b/i,
  /\bpayment\b/i,
  /\burgent\b/i,
  /action required/i,
  /\boffer\b/i,
  /\bdue\b/i,
];

const NO_REPLY = /^(no-?reply|do-?not-?reply|noreply|donotreply|notifications?|alerts?|billing)(@|\+|-|$)/i;

export function isNoReplySender(address: string): boolean {
  return NO_REPLY.test(address);
}

/**
 * Pure function: same signals in, same result out. No clock, no network, no database.
 * That is what makes it testable and explainable.
 */
export function classify(signals: Signals): Classification {
  let score = 0;
  const matched: MatchedSignal[] = [];

  const add = (signal: string, points: number) => {
    score += points;
    matched.push({ signal, points });
  };

  if (signals.isDirectRecipient) add("direct_recipient", 25);
  if (!signals.hasListHeaders) add("not_bulk", 15);
  if (signals.hasGmailImportant) add("gmail_important", 20);
  if (signals.hasGmailPromotions) add("gmail_promotions", -20);
  if (signals.isNoReplySender) add("no_reply_sender", -10);
  if (signals.hasListHeaders) add("list_headers", -15);

  const text = signals.subjectAndSnippet;
  const transactional = TRANSACTIONAL.some((re) => re.test(text));

  if (transactional) {
    add("transactional_keyword", 30);
  } else if (ACTION.some((re) => re.test(text))) {
    add("action_keyword", 10);
  }

  const clamped = Math.max(0, Math.min(100, score));

  // The override. Without it, a bank alert from no-reply@ carrying List-Unsubscribe
  // scores 25 + 30 - 10 - 15 = 30 and lands in LOW_PRIORITY.
  if (transactional) {
    const floored = Math.max(clamped, 70);
    return {
      category: "IMPORTANT",
      priorityScore: floored,
      reason: { version: VERSION, score: floored, matched, override: "transactional" },
    };
  }

  let category: Category;
  if ((signals.hasGmailPromotions || signals.hasListHeaders) && clamped < 70) {
    category = "PROMOTION";
  } else if (clamped >= 70) {
    category = "IMPORTANT";
  } else if (clamped >= 40) {
    category = "NORMAL";
  } else {
    category = "LOW_PRIORITY";
  }

  return {
    category,
    priorityScore: clamped,
    reason: { version: VERSION, score: clamped, matched },
  };
}
