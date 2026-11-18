/**
 * Proves the notification ledger: send twice, only one row, second call does nothing.
 * Run with: npx tsx scripts/notify-check.ts
 */
import { prisma } from "../src/lib/prisma";
import { sendAlertForEmail } from "../src/modules/notifications/notifier";

async function main() {
  const email = await prisma.email.findFirst({
    where: { displayCategory: "IMPORTANT" },
    orderBy: { receivedAt: "desc" },
    select: { id: true, subject: true, priorityScore: true, senderDomain: true },
  });

  if (!email) {
    console.log("no IMPORTANT email to test with");
    return;
  }

  console.log("target:", email.subject.slice(0, 40), "| score", email.priorityScore);
  console.log("devices:", await prisma.deviceToken.count());

  const first = await sendAlertForEmail(email.id);
  const second = await sendAlertForEmail(email.id);

  console.log("first  call:", first);
  console.log("second call:", second);

  const rows = await prisma.notificationLog.findMany({
    where: { emailId: email.id },
    select: { dedupeKey: true, status: true, error: true },
  });
  console.log("rows for this email:", rows.length, JSON.stringify(rows));
  console.log("devices after:", await prisma.deviceToken.count());
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
