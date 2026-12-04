import { join } from "node:path";
import { Router } from "express";

function page(title: string, description: string, content: string): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="${description}">
  <title>${title}</title>
  <link rel="stylesheet" href="/inboxzero.css">
</head>
<body>
  <header class="site-header">
    <a class="wordmark" href="/">Inbox<span>Zero</span></a>
    <nav aria-label="Main"><a href="/privacy">Privacy policy</a></nav>
  </header>
  ${content}
</body>
</html>`;
}

const homepage = page(
  "InboxZero — Gmail triage for Android",
  "InboxZero helps you prioritize incoming Gmail messages and get alerts for mail that needs your attention.",
  `<main class="home">
    <section class="hero">
      <h1>See the email that needs your attention.</h1>
      <p class="lede">InboxZero is an Android app that organizes your Gmail inbox by priority so you can find messages that need a reply or action.</p>
      <a class="button" href="https://github.com/Ammar-Meman/InboxZero#android-apk-installation">Get InboxZero for Android</a>
    </section>
    <section class="how-it-works" aria-labelledby="how-it-works">
      <h2 id="how-it-works">How it works</h2>
      <dl>
        <div><dt>Connect Gmail</dt><dd>Sign in to InboxZero and grant read-only access to the Gmail account you want to organize.</dd></div>
        <div><dt>Review your inbox</dt><dd>InboxZero uses message details to sort synced mail and show why a message was flagged. You can adjust its priority in the app.</dd></div>
        <div><dt>Get timely alerts</dt><dd>Enable notifications on your device to receive alerts for new messages InboxZero marks as important.</dd></div>
      </dl>
    </section>
    <p class="policy-link">Read the <a href="/privacy">privacy policy</a> to see what InboxZero reads from Gmail and how to manage your data.</p>
  </main>`,
);

export function createPublicRouter(supportEmail: string): Router {
  const contact = `mailto:${encodeURIComponent(supportEmail).replace("%40", "@")}`;
  const privacy = page(
    "Privacy policy — InboxZero",
    "How InboxZero accesses, uses, stores, and shares data, and how to request deletion.",
    `<main class="policy">
      <h1>Privacy policy</h1>
      <p class="lede">This policy explains how InboxZero handles your account details and the Gmail data you choose to connect.</p>

      <h2>What InboxZero collects</h2>
      <p>When you create an InboxZero account, the service stores your name, email address, and a hashed password. If you enable push notifications, InboxZero stores your device’s push token and notification channel.</p>
      <p>When you connect Gmail, Google asks you to grant InboxZero read-only access. InboxZero reads your Gmail address and inbox information such as message and thread identifiers, sender details, subject lines, short previews, timestamps, and labels. It uses selected recipient and mailing-list headers to calculate priority.</p>

      <h2>How InboxZero uses and stores Gmail data</h2>
      <p>InboxZero uses this information to show your inbox, classify and explain message priority, incorporate your feedback, and alert you to important new messages. It stores an encrypted Google refresh token for background sync and keeps imported message records and classification results in its database.</p>

      <h2>Services that help deliver InboxZero</h2>
      <p>InboxZero runs its server on Northflank and Render and stores its application database in Neon. Google Cloud Pub/Sub delivers mailbox change notifications to InboxZero. If you enable push alerts, Expo and Firebase Cloud Messaging deliver them to your device. An important-mail notification can include the sender’s domain, the priority score, and an InboxZero message identifier.</p>
      <p>InboxZero’s use and transfer of information received through Google Workspace APIs adheres to the <a href="https://developers.google.com/workspace/workspace-api-user-data-developer-policy#limited-use">Google Workspace User Data and Developer Policy</a>, including its Limited Use requirements.</p>

      <h2>Manage access and request deletion</h2>
      <p>You can remove InboxZero’s Gmail access from your <a href="https://myaccount.google.com/connections">Google Account connections</a>. This ends InboxZero’s authorization to sync Gmail. Previously imported records can remain in InboxZero until a deletion request is processed.</p>
      <p>To request deletion of your imported Gmail data or your InboxZero account, <a href="${contact}">email InboxZero support</a> from the address associated with your InboxZero account. Tell us whether you want to delete one connected mailbox’s data or your full account. We may ask you to verify that you control the account before acting on the request.</p>

      <h2>Contact</h2>
      <p><a href="${contact}">Email InboxZero support</a> with questions about this policy or how InboxZero handles your data.</p>
    </main>`,
  );

  const router = Router();
  router.get("/", (_req, res) => {
    res.type("html").send(homepage);
  });
  router.get("/privacy", (_req, res) => {
    res.type("html").send(privacy);
  });
  router.get("/inboxzero.css", (_req, res) => {
    res.sendFile(join(__dirname, "inboxzero.css"));
  });
  return router;
}
