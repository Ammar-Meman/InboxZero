import { Router } from "express";
import Expo from "expo-server-sdk";
import { prisma } from "../../lib/prisma";
import { AppError } from "../../lib/errors";
import { authenticate, type AuthedRequest } from "../../middleware/auth";
import { sendTestPush } from "./notifier";

export const notificationsRouter = Router();

notificationsRouter.post("/devices", authenticate, async (req, res) => {
  const { id: userId } = (req as AuthedRequest).user;
  const body = req.body as { expoPushToken?: unknown; platform?: unknown };

  const token = body.expoPushToken;
  if (typeof token !== "string" || !Expo.isExpoPushToken(token)) {
    throw new AppError(400, "VALIDATION_FAILED", "expoPushToken must be a valid Expo push token");
  }

  const platform = typeof body.platform === "string" ? body.platform : "android";

  // Upsert by token: reinstalling the app can move a token to a different user.
  const device = await prisma.deviceToken.upsert({
    where: { expoPushToken: token },
    create: { userId, expoPushToken: token, platform },
    update: { userId, platform },
    select: { id: true, platform: true, createdAt: true },
  });

  res.status(201).json(device);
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
