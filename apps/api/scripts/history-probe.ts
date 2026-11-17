/**
 * Diagnostic: checks whether history.list returns change entries with joined `fields`.
 * Usage: npx tsx scripts/history-probe.ts [emailAddress]
 */
import { prisma } from "../src/lib/prisma";
import { getAccessToken } from "../src/modules/accounts/tokenManager";

const targetEmail = process.argv[2] || process.env.PROBE_EMAIL;

async function findAccount() {
  return prisma.emailAccount.findFirst({
    where: targetEmail ? { emailAddress: targetEmail } : undefined,
  });
}

async function probe(label: string, url: URL) {
  const account = await findAccount();
  if (!account?.historyId) throw new Error("no account/cursor");

  const token = await getAccessToken(account.id);
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  const body = await res.text();

  let entries = 0;
  let added = 0;
  try {
    const json = JSON.parse(body) as {
      history?: { messagesAdded?: unknown[] }[];
      historyId?: string;
    };
    entries = json.history?.length ?? 0;
    for (const h of json.history ?? []) added += h.messagesAdded?.length ?? 0;
  } catch {
    /* not json */
  }

  console.log(`\n--- ${label} ---`);
  console.log("status      :", res.status);
  console.log("body length :", body.length);
  console.log("entries     :", entries);
  console.log("messagesAdded:", added);
  console.log("first 220   :", body.slice(0, 220).replace(/\s+/g, " "));
}

async function main() {
  const account = await findAccount();
  if (!account?.historyId) throw new Error("no cursor");
  console.log("account:", account.emailAddress, "stored historyId:", account.historyId);

  const base = "https://gmail.googleapis.com/gmail/v1/users/me/history";

  const a = new URL(base);
  a.searchParams.set("startHistoryId", account.historyId);
  a.searchParams.set("labelId", "INBOX");
  a.searchParams.append("historyTypes", "messageAdded");
  a.searchParams.append("historyTypes", "messageDeleted");
  a.searchParams.append("historyTypes", "labelAdded");
  a.searchParams.append("historyTypes", "labelRemoved");
  a.searchParams.append("fields", "history/messagesAdded/message/id");
  a.searchParams.append("fields", "nextPageToken");
  a.searchParams.append("fields", "historyId");

  const b = new URL(base);
  b.searchParams.set("startHistoryId", account.historyId);
  b.searchParams.set("labelId", "INBOX");
  b.searchParams.append("historyTypes", "messageAdded");
  b.searchParams.append("historyTypes", "messageDeleted");
  b.searchParams.append("historyTypes", "labelAdded");
  b.searchParams.append("historyTypes", "labelRemoved");
  b.searchParams.set(
    "fields",
    "history/messagesAdded/message/id,history/messagesDeleted/message/id,nextPageToken,historyId",
  );

  await probe("A: fields repeated (broken)", a);
  await probe("B: fields joined (correct)", b);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
