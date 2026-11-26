import { Router } from "express";
import Expo from "expo-server-sdk";
import { prisma } from "../../lib/prisma";
import { AppError } from "../../lib/errors";
import { authenticate, type AuthedRequest } from "../../middleware/auth";
import { sendTestPush } from "./notifier";

export const notificationsRouter = Router();

export const ALLOWED_CHANNEL_IDS = new Set([
  "default",
  "inboxzero_chime",
  "inboxzero_pulse",
  "inboxzero_cascade",
  "inboxzero_custom",
]);

function assertValidChannelId(value: unknown): string {
  if (typeof value !== "string" || !ALLOWED_CHANNEL_IDS.has(value)) {
    throw new AppError(
      400,
      "VALIDATION_FAILED",
      `channelId must be one of: ${Array.from(ALLOWED_CHANNEL_IDS).join(", ")}`,
    );
  }
  return value;
}

notificationsRouter.post("/devices", authenticate, async (req, res) => {
  const { id: userId } = (req as AuthedRequest).user;
  const body = req.body as {
    expoPushToken?: unknown;
    platform?: unknown;
    channelId?: unknown;
  };

  const token = body.expoPushToken;
  if (typeof token !== "string" || !Expo.isExpoPushToken(token)) {
    throw new AppError(400, "VALIDATION_FAILED", "expoPushToken must be a valid Expo push token");
  }

  const platform = typeof body.platform === "string" ? body.platform : "android";
  const channelId =
    body.channelId !== undefined ? assertValidChannelId(body.channelId) : undefined;

  // Upsert by token: reinstalling the app can move a token to a different user.
  const device = await prisma.deviceToken.upsert({
    where: { expoPushToken: token },
    create: {
      userId,
      expoPushToken: token,
      platform,
      ...(channelId ? { channelId } : {}),
    },
    update: {
      userId,
      platform,
      ...(channelId ? { channelId } : {}),
    },
    select: { id: true, platform: true, channelId: true, createdAt: true },
  });

  res.status(201).json(device);
});

notificationsRouter.get("/devices/sound", authenticate, async (req, res) => {
  const { id: userId } = (req as AuthedRequest).user;
  const device = await prisma.deviceToken.findFirst({
    where: { userId },
    orderBy: { createdAt: "desc" },
    select: { channelId: true },
  });
  res.json({ channelId: device?.channelId ?? "inboxzero_chime" });
});

notificationsRouter.patch("/devices/sound", authenticate, async (req, res) => {
  const { id: userId } = (req as AuthedRequest).user;
  const body = req.body as { channelId?: unknown; expoPushToken?: unknown };
  const channelId = assertValidChannelId(body.channelId);

  const token = typeof body.expoPushToken === "string" ? body.expoPushToken : undefined;
  const result = await prisma.deviceToken.updateMany({
    where: token ? { userId, expoPushToken: token } : { userId },
    data: { channelId },
  });

  res.json({ channelId, updated: result.count });
});

notificationsRouter.delete("/devices/:token", authenticate, async (req, res) => {
  const { id: userId } = (req as AuthedRequest).user;
  const token = String(req.params.token);

  await prisma.deviceToken.deleteMany({ where: { expoPushToken: token, userId } });
  res.status(204).end();
});

notificationsRouter.post("/notifications/test", authenticate, async (req, res) => {
  const { id: userId } = (req as AuthedRequest).user;
  const result = await sendTestPush(userId);
  res.json(result);
});

notificationsRouter.get("/notifications", authenticate, async (req, res) => {
  const { id: userId } = (req as AuthedRequest).user;
  const limit = Math.min(Number(req.query.limit ?? 50) || 50, 100);

  const notifications = await prisma.notificationLog.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: {
      id: true,
      emailId: true,
      status: true,
      error: true,
      sentAt: true,
      createdAt: true,
      email: { select: { subject: true, senderAddress: true, priorityScore: true } },
    },
  });

  res.json({ notifications });
});
