import { Router } from "express";
import type { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { AppError } from "../../lib/errors";
import { authenticate, type AuthedRequest } from "../../middleware/auth";

export const emailsRouter = Router();

const CATEGORIES = ["IMPORTANT", "NORMAL", "PROMOTION", "LOW_PRIORITY"] as const;
type CategoryName = (typeof CATEGORIES)[number];

const LIST_FIELDS = {
  id: true,
  accountId: true,
  senderName: true,
  senderAddress: true,
  subject: true,
  snippet: true,
  isRead: true,
  receivedAt: true,
  category: true,
  displayCategory: true,
  priorityScore: true,
  feedback: true,
} satisfies Prisma.EmailSelect;

function parseCursor(raw: string): { receivedAt: Date; id: string } {
  const decoded = Buffer.from(raw, "base64").toString("utf8");
  const [iso, id] = decoded.split("|");
  const date = new Date(iso ?? "");
  if (!id || Number.isNaN(date.getTime())) {
    throw new AppError(400, "VALIDATION_FAILED", "Invalid cursor");
  }
  return { receivedAt: date, id };
}

emailsRouter.get("/emails", authenticate, async (req, res) => {
  const { id: userId } = (req as AuthedRequest).user;

  const limitRaw = Number(req.query.limit ?? 25);
  const limit = Math.min(Math.max(Number.isFinite(limitRaw) ? limitRaw : 25, 1), 100);

  const accountId = typeof req.query.accountId === "string" ? req.query.accountId : undefined;
  const category = typeof req.query.category === "string" ? req.query.category : undefined;
  const cursorRaw = typeof req.query.cursor === "string" ? req.query.cursor : undefined;
  const searchRaw = typeof req.query.q === "string" ? req.query.q.trim() : "";
  const unreadOnly = req.query.unread === "true";

  if (category && !CATEGORIES.includes(category as CategoryName)) {
    throw new AppError(400, "VALIDATION_FAILED", `category must be one of ${CATEGORIES.join(", ")}`);
  }

  const filters: Prisma.EmailWhereInput[] = [{ userId, deletedAt: null }];
  if (accountId) filters.push({ accountId });
  if (category) filters.push({ displayCategory: category as CategoryName });
  if (unreadOnly) filters.push({ isRead: false });
  if (searchRaw) {
    filters.push({
      OR: [
        { subject: { contains: searchRaw, mode: "insensitive" } },
        { senderName: { contains: searchRaw, mode: "insensitive" } },
        { senderAddress: { contains: searchRaw, mode: "insensitive" } },
        { snippet: { contains: searchRaw, mode: "insensitive" } },
      ],
    });
  }

  if (cursorRaw) {
    const { receivedAt, id } = parseCursor(cursorRaw);
    filters.push({
      OR: [{ receivedAt: { lt: receivedAt } }, { receivedAt, id: { lt: id } }],
    });
  }

  const rows = await prisma.email.findMany({
    where: { AND: filters },
    orderBy: [{ receivedAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    select: LIST_FIELDS,
  });

  const hasMore = rows.length > limit;
  const emails = hasMore ? rows.slice(0, limit) : rows;
  const last = emails[emails.length - 1];

  res.json({
    emails,
    pageInfo: {
      hasMore,
      nextCursor: hasMore && last
        ? Buffer.from(`${last.receivedAt.toISOString()}|${last.id}`).toString("base64")
        : null,
    },
  });
});

emailsRouter.get("/emails/summary", authenticate, async (req, res) => {
  const { id: userId } = (req as AuthedRequest).user;

  const [catUnread, accountUnread] = await Promise.all([
    prisma.email.groupBy({
      by: ["displayCategory"],
      where: { userId, deletedAt: null, isRead: false },
      _count: { _all: true },
    }),
    prisma.email.groupBy({
      by: ["accountId"],
      where: { userId, deletedAt: null, isRead: false },
      _count: { _all: true },
    }),
  ]);

  const byCategory: Record<CategoryName, number> = {
    IMPORTANT: 0,
    NORMAL: 0,
    PROMOTION: 0,
    LOW_PRIORITY: 0,
  };
  let unreadTotal = 0;
  for (const row of catUnread) {
    byCategory[row.displayCategory] = row._count._all;
    unreadTotal += row._count._all;
  }

  const byAccount: Record<string, number> = {};
  for (const row of accountUnread) {
    byAccount[row.accountId] = row._count._all;
  }

  res.json({ unreadTotal, byCategory, byAccount });
});

emailsRouter.get("/emails/:id", authenticate, async (req, res) => {
  const { id: userId } = (req as AuthedRequest).user;
  const emailId = String(req.params.id);

  const email = await prisma.email.findFirst({
    where: { id: emailId, userId, deletedAt: null },
    include: { account: { select: { emailAddress: true } } },
  });

  if (!email) throw new AppError(404, "NOT_FOUND", "Email not found");
  res.json(email);
});

emailsRouter.patch("/emails/:id/feedback", authenticate, async (req, res) => {
  const { id: userId } = (req as AuthedRequest).user;
  const emailId = String(req.params.id);
  const feedback = (req.body as { feedback?: unknown }).feedback;

  if (feedback !== "MATTERS" && feedback !== "NOT_MATTERS" && feedback !== null) {
    throw new AppError(400, "VALIDATION_FAILED", "feedback must be MATTERS, NOT_MATTERS or null");
  }

  const email = await prisma.email.findFirst({ where: { id: emailId, userId } });
  if (!email) throw new AppError(404, "NOT_FOUND", "Email not found");

  const displayCategory =
    feedback === "MATTERS"
      ? "IMPORTANT"
      : feedback === "NOT_MATTERS"
        ? "LOW_PRIORITY"
        : email.category;

  const updated = await prisma.email.update({
    where: { id: emailId },
    data: { feedback, displayCategory },
    select: { id: true, category: true, displayCategory: true, feedback: true },
  });

  res.json(updated);
});

emailsRouter.get("/digest/today", authenticate, async (req, res) => {
  const { id: userId } = (req as AuthedRequest).user;

  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const emails = await prisma.email.findMany({
    where: { userId, deletedAt: null, receivedAt: { gte: startOfDay } },
    orderBy: [{ receivedAt: "desc" }],
    select: LIST_FIELDS,
  });

  const counts = { IMPORTANT: 0, NORMAL: 0, PROMOTION: 0, LOW_PRIORITY: 0 };
  for (const email of emails) counts[email.displayCategory] += 1;

  // Format from local parts, NOT toISOString(): a +05:30 offset turns local
  // midnight into 18:30 UTC of the previous day, which labels the digest wrong.
  const localDate = [
    startOfDay.getFullYear(),
    String(startOfDay.getMonth() + 1).padStart(2, "0"),
    String(startOfDay.getDate()).padStart(2, "0"),
  ].join("-");

  res.json({
    date: localDate,
    total: emails.length,
    unread: emails.filter((e) => !e.isRead).length,
    counts,
    needsYou: emails.filter((e) => e.displayCategory === "IMPORTANT"),
  });
});
