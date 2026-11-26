import Expo, { type ExpoPushMessage, type ExpoPushTicket } from "expo-server-sdk";
import { prisma } from "../../lib/prisma";
import { logger } from "../../lib/logger";

const expo = new Expo();

/** Never alert on stale mail: a week-old backlog after a re-auth must not buzz. */
const ALERT_WINDOW_MS = 60 * 60 * 1000;

export type AlertOutcome = "sent" | "skipped" | "already_sent" | "failed";

type DeviceRow = { expoPushToken: string; channelId: string };

/** Maps registered devices to high-priority push payloads targeting each device's channel. */
function buildPushMessages(
  devices: DeviceRow[],
  payload: Omit<ExpoPushMessage, "to" | "sound" | "priority" | "channelId">,
): ExpoPushMessage[] {
  return devices
    .filter((device) => Expo.isExpoPushToken(device.expoPushToken))
    .map((device) => ({
      ...payload,
      to: device.expoPushToken,
      sound: "default",
      priority: "high",
      channelId: device.channelId || "default",
    }));
}

export async function sendAlertForEmail(emailId: string): Promise<AlertOutcome> {
  const email = await prisma.email.findUnique({ where: { id: emailId } });

  if (!email) return "skipped";
  if (email.displayCategory !== "IMPORTANT") return "skipped";
  if (Date.now() - email.receivedAt.getTime() > ALERT_WINDOW_MS) return "skipped";

  const devices = await prisma.deviceToken.findMany({ where: { userId: email.userId } });
  if (devices.length === 0) return "skipped";

  const dedupeKey = `alert:${email.id}`;

  // Insert BEFORE sending. The unique key is the duplicate guard: a second call
  // hits P2002 and returns early, so at most one alert row can ever exist.
  try {
    await prisma.notificationLog.create({
      data: { userId: email.userId, emailId: email.id, dedupeKey, status: "PENDING" },
    });
  } catch (err) {
    if ((err as { code?: string }).code === "P2002") return "already_sent";
    throw err;
  }

  const messages = buildPushMessages(devices, {
    title: "Important email",
    body: `${email.senderDomain} · score ${email.priorityScore}`,
    data: { emailId: email.id },
  });

  if (messages.length === 0) {
    await prisma.notificationLog.update({
      where: { dedupeKey },
      data: { status: "FAILED", error: "no valid expo push token" },
    });
    return "failed";
  }

  try {
    const tickets: ExpoPushTicket[] = [];
    for (const chunk of expo.chunkPushNotifications(messages)) {
      tickets.push(...(await expo.sendPushNotificationsAsync(chunk)));
    }

    const failedTicket = tickets.find((ticket) => ticket.status === "error");
    if (failedTicket && failedTicket.status === "error") {
      await prisma.notificationLog.update({
        where: { dedupeKey },
        data: { status: "FAILED", error: `${failedTicket.details?.error ?? "unknown"}` },
      });

      if (failedTicket.details?.error === "DeviceNotRegistered") {
        const badToken = failedTicket.details.expoPushToken;
        if (badToken) {
          await prisma.deviceToken.deleteMany({ where: { expoPushToken: badToken } });
          logger.warn({ accountEmail: email.senderDomain }, "removed a dead push token");
        }
      }
      return "failed";
    }

    await prisma.notificationLog.update({
      where: { dedupeKey },
      data: { status: "SENT", sentAt: new Date() },
    });
    return "sent";
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await prisma.notificationLog.update({
      where: { dedupeKey },
      data: { status: "FAILED", error: message.slice(0, 300) },
    });
    logger.error({ err, emailId }, "push send failed");
    return "failed";
  }
}

/** Used by POST /notifications/test so the phone can be proven before real mail. */
export async function sendTestPush(userId: string): Promise<{ sent: number }> {
  const devices = await prisma.deviceToken.findMany({ where: { userId } });
  const messages = buildPushMessages(devices, {
    title: "InboxZero test",
    body: "Push notifications are wired correctly.",
  });

  if (messages.length === 0) return { sent: 0 };

  const tickets = await expo.sendPushNotificationsAsync(messages);
  return { sent: tickets.filter((t) => t.status === "ok").length };
}
