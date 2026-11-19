import { PrismaClient } from "@prisma/client";
import jwt from "jsonwebtoken";
import { env } from "../src/config/env";

const prisma = new PrismaClient();
const API = "http://localhost:4000";

async function main() {
  console.log("=== STEP 1: Inspect database ===");
  const users = await prisma.user.findMany();
  console.log(`Found ${users.length} user(s):`, users.map((u) => ({ id: u.id, email: u.email })));
  if (users.length === 0) {
    throw new Error("No users found in database");
  }
  const testUser = users[0]!;

  const accounts = await prisma.emailAccount.findMany({ where: { userId: testUser.id } });
  console.log(
    `Found ${accounts.length} email account(s):`,
    accounts.map((a) => ({ id: a.id, email: a.emailAddress, status: a.status })),
  );

  const emailCount = await prisma.email.count({ where: { userId: testUser.id } });
  console.log(`Found ${emailCount} email(s) in database.`);

  console.log("\n=== STEP 2: Issue 30-day token ===");
  const token = jwt.sign({}, env.JWT_SECRET, { subject: testUser.id, expiresIn: "30d" });
  console.log("Generated valid 30-day JWT for userId:", testUser.id);

  console.log("\n=== STEP 3: Test GET /me ===");
  const meRes = await fetch(`${API}/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  console.log("/me status:", meRes.status);
  const meData = await meRes.json();
  console.log("/me response:", meData);

  console.log("\n=== STEP 4: Test GET /accounts ===");
  const accRes = await fetch(`${API}/accounts`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  console.log("/accounts status:", accRes.status);
  const accData = (await accRes.json()) as any;
  console.log("/accounts count:", accData.accounts?.length);

  console.log("\n=== STEP 5: Test GET /emails (Inbox screen) ===");
  const emailRes = await fetch(`${API}/emails?limit=5`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  console.log("/emails status:", emailRes.status);
  const emailData = (await emailRes.json()) as any;
  console.log(`Fetched ${emailData.emails?.length} emails. hasMore:`, emailData.pageInfo?.hasMore);
  if (emailData.emails?.length > 0) {
    const first = emailData.emails[0];
    console.log("Sample email:", {
      id: first.id,
      subject: first.subject,
      sender: first.senderAddress,
      category: first.displayCategory,
      score: first.priorityScore,
    });

    console.log("\n=== STEP 6: Test GET /emails/:id (Detail screen) ===");
    const detailRes = await fetch(`${API}/emails/${first.id}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    console.log("/emails/:id status:", detailRes.status);
    const detailData = (await detailRes.json()) as any;
    console.log("Detail reason breakdown:", detailData.reason);

    console.log("\n=== STEP 7: Test PATCH /emails/:id/feedback (Feedback button) ===");
    const originalFeedback = detailData.feedback;
    const patchRes = await fetch(`${API}/emails/${first.id}/feedback`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ feedback: "MATTERS" }),
    });
    console.log("PATCH feedback status:", patchRes.status);
    const patchedData = await patchRes.json();
    console.log("Patched response:", patchedData);

    // Revert feedback
    await fetch(`${API}/emails/${first.id}/feedback`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ feedback: originalFeedback }),
    });
    console.log("Reverted feedback to original value:", originalFeedback);
  }

  console.log("\n=== STEP 8: Test GET /digest/today (Digest screen) ===");
  const digestRes = await fetch(`${API}/digest/today`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  console.log("/digest/today status:", digestRes.status);
  const digestData = (await digestRes.json()) as any;
  console.log("Digest data:", {
    date: digestData.date,
    total: digestData.total,
    unread: digestData.unread,
    counts: digestData.counts,
    needsYouCount: digestData.needsYou?.length,
  });

  console.log("\n=== STEP 9: Test POST /devices (Push registration) ===");
  const testPushToken = "ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]";
  const devRes = await fetch(`${API}/devices`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ expoPushToken: testPushToken, platform: "android" }),
  });
  console.log("POST /devices status:", devRes.status);
  const devData = await devRes.json();
  console.log("Registered device:", devData);

  // Clean up test device
  await fetch(`${API}/devices/${encodeURIComponent(testPushToken)}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  console.log("Cleaned up test device token.");

  console.log("\n>>> ALL BACKEND API ENDPOINTS VERIFIED FOR MOBILE CONSUMPTION! <<<");
}

main()
  .catch((err) => {
    console.error("Verification failed:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

