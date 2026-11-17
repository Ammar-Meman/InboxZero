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

const VERSION = "1.2.2";

/**
 * Money, security and account events.
 * "transaction" alone was too broad (marketing mail says "transaction history"),
 * so it now requires the word "alert" next to it.
 */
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
  /transaction alert/i,
  /\bdebited\b/i,
  /\bcredited\b/i,
  /new sign-?in/i,
  /recovery (email|phone|address)/i,
  /app password/i,
  /2-step verification|two-step verification/i,
];

/**
 * Words that ask something of you. Graded, because "deadline" and "offer" are
 * not the same threat, and because a message can contain several of them.
 * "due" alone is excluded - "due to maintenance" is not a deadline; "due date" is.
 */
const STRONG_ACTION = [
  /\bdeadline\b/i,
  /\burgent\b/i,
  /action required/i,
  /\boverdue\b/i,
  /payment due/i,
  /\bdue date\b/i,
  /\bdue (on|by|in|within|today|tomorrow)\b/i,
  /\bexpir(e|es|ing|ed)\b/i,
];

const WEAK_ACTION = [
  /\bpayment\b/i,
  /\binvoice\b/i,
  /\binterview\b/i,
  /\boffer\b/i,
  /\breminder\b/i,
  /\bsubmission\b/i,
];

const KEYWORD_CAP = 30;

/**
 * Good news words. On their own they are worthless - "Congratulations, you have
 * been selected for a 20% discount" is a promotion. They only count when a human
 * wrote to you directly and it is not a bulk send, where they are a real tiebreak.
 */
const ACHIEVEMENT = [
  /congratulations/i,
  /\bselected\b/i,
  /you have been chosen/i,
  /\bshortlisted\b/i,
];

const NO_REPLY = /^(no-?reply|do-?not-?reply|noreply|donotreply|notifications?|alerts?|billing)(@|\+|-|$)/i;

export function isNoReplySender(address: string): boolean {
  return NO_REPLY.test(address);
}

/**
 * Pure function: same signals in, same result out. No clock, no network, no database.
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
  } else {
    const strongHits = STRONG_ACTION.filter((re) => re.test(text)).length;
    const weakHits = WEAK_ACTION.filter((re) => re.test(text)).length;
    const keywordPoints = Math.min(strongHits * 20 + weakHits * 10, KEYWORD_CAP);

    if (keywordPoints > 0) {
      add("action_keyword", keywordPoints);
    }

    const personal = signals.isDirectRecipient && !signals.hasListHeaders;
    if (personal && ACHIEVEMENT.some((re) => re.test(text))) {
      // 10, matching a weak action word: "you've been selected" is as actionable
      // as "payment". 8 was arbitrary and left genuine mail 2 points short of 70.
      add("achievement_keyword", 10);
    }
  }

  const clamped = Math.max(0, Math.min(100, score));

  // The override. Without it a bank alert from no-reply@ carrying List-Unsubscribe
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
