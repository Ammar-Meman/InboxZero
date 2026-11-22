// Shared TypeScript types matching the Prisma schema / API responses.

export type Category = "IMPORTANT" | "NORMAL" | "PROMOTION" | "LOW_PRIORITY";
export type Feedback = "MATTERS" | "NOT_MATTERS" | null;

export interface User {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

export interface EmailAccount {
  id: string;
  emailAddress: string;
  status: "CONNECTED" | "NEEDS_REAUTH";
  lastSyncedAt: string | null;
  historyId: string | null;
  createdAt: string;
}

export interface EmailSummary {
  id: string;
  accountId: string;
  senderName: string | null;
  senderAddress: string;
  subject: string;
  snippet: string;
  isRead: boolean;
  receivedAt: string;
  category: Category;
  displayCategory: Category;
  priorityScore: number;
  feedback: Feedback;
}

export interface MatchedSignal {
  signal: string;
  points: number;
}

export interface ClassificationReason {
  version: string;
  score: number;
  matched: MatchedSignal[];
  override?: string;
}

export interface EmailDetail extends EmailSummary {
  senderDomain: string;
  threadId: string;
  labelIds: string[];
  isDirectRecipient: boolean;
  hasListHeaders: boolean;
  reason: ClassificationReason;
  classificationVersion: string;
  account: { emailAddress: string };
  createdAt: string;
  updatedAt: string;
}

export interface PageInfo {
  hasMore: boolean;
  nextCursor: string | null;
}

export interface DigestResponse {
  date: string;
  total: number;
  unread: number;
  counts: Record<Category, number>;
  needsYou: EmailSummary[];
}

export interface EmailsSummaryResponse {
  unreadTotal: number;
  byCategory: Record<Category, number>;
  byAccount: Record<string, number>;
}

export type DrawerRoute = "Inbox" | "Digest" | "Settings";

export interface MailboxFilter {
  category: Category | null;
  accountId: string | null;
  label: string;
}


