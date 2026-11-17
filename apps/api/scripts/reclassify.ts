/**
 * Re-runs the classifier over every stored email using data already in the database.
 * No Gmail calls, no re-import. Feedback overrides are preserved.
 *
 * Run with: npx tsx scripts/reclassify.ts
 */
import { prisma } from "../src/lib/prisma";
import { classify, isNoReplySender } from "../src/modules/classification/classifier";

async function main() {
  const emails = await prisma.email.findMany({
    select: {
      id: true,
      category: true,
      priorityScore: true,
      feedback: true,
      labelIds: true,
      isDirectRecipient: true,
      hasListHeaders: true,
      senderAddress: true,
      subject: true,
      snippet: true,
      reason: true,
    },
  });

  let changed = 0;
  const before: Record<string, number> = {};
  const after: Record<string, number> = {};

  for (const email of emails) {
    before[email.category] = (before[email.category] ?? 0) + 1;

    const next = classify({
      isDirectRecipient: email.isDirectRecipient,
      hasListHeaders: email.hasListHeaders,
      isNoReplySender: isNoReplySender(email.senderAddress),
      hasGmailImportant: email.labelIds.includes("IMPORTANT"),
      hasGmailPromotions: email.labelIds.includes("CATEGORY_PROMOTIONS"),
      subjectAndSnippet: `${email.subject}\n${email.snippet}`,
    });

    after[next.category] = (after[next.category] ?? 0) + 1;

    const displayCategory =
      email.feedback === "MATTERS"
        ? "IMPORTANT"
        : email.feedback === "NOT_MATTERS"
          ? "LOW_PRIORITY"
          : next.category;

    if (next.category !== email.category || next.priorityScore !== email.priorityScore) {
      changed += 1;
    }

    await prisma.email.update({
      where: { id: email.id },
      data: {
        category: next.category,
        displayCategory,
        priorityScore: next.priorityScore,
        reason: next.reason as unknown as object,
        classificationVersion: next.reason.version,
      },
    });
  }

  console.log("total emails :", emails.length);
  console.log("changed      :", changed);
  console.log("before       :", JSON.stringify(before));
  console.log("after        :", JSON.stringify(after));
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
