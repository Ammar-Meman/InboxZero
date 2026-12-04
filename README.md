# InboxZero

[![Android APK](https://img.shields.io/badge/Android_APK-Download_v1.0.0-1659b5?style=for-the-badge&logo=android&logoColor=white)](https://expo.dev/artifacts/eas/EyOYarwXWq8reCeEMHaVLOZkALbq20jK67u3xpmTz04.apk)
[![GitHub Tag](https://img.shields.io/badge/GitHub_Tag-v1.0.0-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/Ammar-Meman/InboxZero/tags)
[![Primary API](https://img.shields.io/badge/Primary_API-Northflank_24%2F7-10b981?style=for-the-badge)](https://p01--ammar-inboxzero--7grkzlx6cb65.code.run/health)
[![OAuth Relay](https://img.shields.io/badge/OAuth_Relay-Render-46E3B7?style=for-the-badge&logo=render&logoColor=111827)](https://inboxzero-ajgw.onrender.com/health)
[![Database](https://img.shields.io/badge/Database-Neon_PostgreSQL-00e599?style=for-the-badge&logo=postgresql&logoColor=111827)](https://p01--ammar-inboxzero--7grkzlx6cb65.code.run/health/ready)
[![Mobile](https://img.shields.io/badge/Mobile-Expo_SDK_58-000020?style=for-the-badge&logo=expo&logoColor=white)](./apps/mobile/package.json)

Personal priority email triage for multiple Gmail accounts — one deterministic, explainable importance score per email, instant real-time push alerts only for messages that actually matter, customizable notification chimes on Android, and a minimalist dark mobile client.

---

## Live Links & Quick Access

| Resource | URL / Endpoint | Purpose |
|---|---|---|
| **Android APK (Preview)** | [Download APK (`v1.0.0`)](https://expo.dev/artifacts/eas/EyOYarwXWq8reCeEMHaVLOZkALbq20jK67u3xpmTz04.apk) | Standalone Android build (`com.inboxzero.app`, EAS build `ca0040f4`, expires Dec 13, 2026) |
| **GitHub Tags / Release** | [`Ammar-Meman/InboxZero/tags`](https://github.com/Ammar-Meman/InboxZero/tags) | Tagged `v1.0.0` release pointing to the APK artifact and changelog |
| **Primary Always-On API (Northflank)** | [`p01--ammar-inboxzero--7grkzlx6cb65.code.run`](https://p01--ammar-inboxzero--7grkzlx6cb65.code.run/health) | 24/7 Docker backend for auth, sync, classification, Pub/Sub webhooks, cron catch-up, and push alerts |
| **OAuth Redirect Relay (Render)** | [`inboxzero-ajgw.onrender.com`](https://inboxzero-ajgw.onrender.com/health) | Handles Google OAuth callbacks (`/accounts/google/callback` → `/oauth/done`) |
| **API Liveness Check** | [`/health`](https://p01--ammar-inboxzero--7grkzlx6cb65.code.run/health) | Process uptime check (`{"status":"ok"}`) |
| **Database Readiness Check** | [`/health/ready`](https://p01--ammar-inboxzero--7grkzlx6cb65.code.run/health/ready) | Verifies live Neon PostgreSQL connectivity (`{"status":"ready"}`) |

> [!NOTE]
> The published EAS APK (`EyOYarwXWq8reCeEMHaVLOZkALbq20jK67u3xpmTz04.apk`) was built with `https://inboxzero-ajgw.onrender.com` as its initial default URL in [`apps/mobile/eas.json`](apps/mobile/eas.json). To use the always-on **Northflank** server without cold starts, tap **Server** on the Login screen inside the app and set it to `https://p01--ammar-inboxzero--7grkzlx6cb65.code.run`. See [Android APK Installation](#android-apk-installation) below.

---

## System Architecture

InboxZero runs as an npm workspaces monorepo (`apps/*`) backed by a split free-tier cloud topology built around **Northflank**, **Render**, **Neon PostgreSQL**, **Google Cloud Pub/Sub**, **Expo Push API / FCM V1**, and **cron-job.org**:

```text
+-------------------+       HTTPS API + JWT        +--------------------------------------------+
|   Android App     | ---------------------------> |  Primary Always-On API (Northflank)        |
|  (apps/mobile)    |                              |  https://p01--ammar-inboxzero...code.run   |
|                   |                              |  • Auth, Sync, Classifier, Digest          |
|  Connect Gmail    | -- Chrome Custom Tabs --+    |  • POST /gmail/webhook (GCP Pub/Sub)       |
|  Tap Notification | <--- FCM V1 / Expo <---+    |  • POST /gmail/catch-up (cron-job.org)     |
+-------------------+                         |    +--------------------------------------------+
                                              |                          |
                                              v                          v
+-------------------+       Redirect       +--------------------+  +---------------------------+
|   Google OAuth    | -------------------> | OAuth Relay        |  |   Neon PostgreSQL DB      |
|  Consent Screen   |  /accounts/google/   | (Render)           |  |  • DATABASE_URL (pooled)  |
+-------------------+       callback       | inboxzero-ajgw     |->|  • DIRECT_URL (migrations)|
                                           | .onrender.com      |  +---------------------------+
                                           +--------------------+
```

### Why Render + Northflank Share One Database
- **Northflank (Free Sandbox, Europe - West)** runs the container [`Dockerfile`](Dockerfile) continuously 24/7 with no inactivity sleep, handling all mobile API traffic, real-time Google Cloud Pub/Sub webhooks (`/gmail/webhook`), and scheduled watch renewals (`/gmail/catch-up`).
- **Google OAuth Top Private Domain restriction** rejects `*.code.run` subdomains in **Authorised redirect URIs**, while allowing `*.onrender.com`. Because of this, **Render** stays online specifically as the lightweight **OAuth Redirect Relay** (`/accounts/google/callback` → `/oauth/done`) sharing the exact same Neon PostgreSQL database (`DATABASE_URL`), `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `TOKEN_ENCRYPTION_KEY`. Once Render writes the encrypted Gmail refresh token to Neon, Northflank immediately decrypts and syncs it.

### Repository Layout

```text
InboxZero/
├── apps/
│   ├── api/                         # Express 5 + Prisma 6 + PostgreSQL backend & Pub/Sub worker
│   │   ├── prisma/                  # schema.prisma (User, EmailAccount, OAuthState, Email, DeviceToken, NotificationLog) & migrations
│   │   ├── scripts/                 # Diagnostics & maintenance scripts (crypto-check, reclassify, upload-fcm-v1, etc.)
│   │   └── src/
│   │       ├── app.ts               # Express app wiring (Helmet, CORS, Pino HTTP logger, error funnel)
│   │       ├── index.ts             # IPv4 DNS priority, boot import recovery, 20s local poller fallback, graceful shutdown
│   │       ├── config/env.ts        # Zod-validated environment schema & 32-byte encryption key loader
│   │       ├── lib/                 # AES-256-GCM crypto vault, Gmail REST wrapper, Prisma singleton, Pino logger
│   │       ├── middleware/          # JWT auth guard, request ID tracking, global error handler
│   │       └── modules/             # auth, accounts, sync, classification, emails, gmail, notifications, health
│   └── mobile/                      # Expo SDK 58 + React Native 0.88.1 Android client
│       ├── assets/                  # App logo, adaptive/monochrome Android icons, 3 bundled WAV alert chimes
│       ├── app.json                 # Expo config (com.inboxzero.app, splash plugin, notification sounds plugin)
│       ├── eas.json                 # EAS build profiles (development, preview APK, production)
│       └── src/
│           ├── components/          # AppDrawer, TopBar, EmailCard, AlertSoundSection, SplashOverlay
│           ├── context/             # AuthContext (JWT hydration from SecureStore, login/signup/logout)
│           ├── lib/                 # API client with runtime base URL override, dark theme tokens, channels & push listeners
│           ├── navigation/          # Drawer-style MainContainer + Native Stack (EmailDetail deep-linking)
│           └── screens/             # LoginScreen, InboxScreen, DigestScreen, EmailDetailScreen, AccountsScreen
├── docs/
│   └── decisions.md                 # Architecture Decision Records (ADRs)
├── Dockerfile                       # Pruned production multi-workspace Node 24 Docker image for Northflank
├── .dockerignore                    # Excludes apps/mobile, .env secrets, and build artifacts from Docker context
├── .easignore                       # Excludes backend/secret artifacts during EAS builds
├── PROGRESS.md                      # Phase-by-phase engineering milestone log
└── package.json                     # Root npm workspaces scripts
```

---

## Complete Feature Breakdown

### Backend (`apps/api`)

- **JWT Auth & Per-User Data Isolation:**
  - Account creation and login (`POST /auth/register`, `POST /auth/login`, `GET /me`) using `bcryptjs` password hashing and 30-day JWTs (configurable via `JWT_EXPIRES_IN` and `REGISTRATION_ENABLED`).
  - Every account, email, digest, notification log, and device token query is strictly scoped by `userId`.
- **Multi-Account Gmail OAuth & Encrypted Token Vault:**
  - Connects any number of Gmail accounts (`gmail.readonly`, `access_type=offline`, `prompt=select_account consent`).
  - Generates single-use 64-character hex CSRF tokens in `OAuthState` (2-hour TTL) claimed atomically (`WHERE usedAt IS NULL AND expiresAt > now()`).
  - Encrypts refresh tokens with **AES-256-GCM** using each account's UUID as **Additional Authenticated Data (AAD)** in [`crypto.ts`](apps/api/src/lib/crypto.ts) so ciphertexts cannot be moved across rows.
  - Manages short-lived access tokens via an in-memory cache with 60-second early refresh, single-flight refresh deduplication, and automatic `NEEDS_REAUTH` status tagging on Google `invalid_grant` responses in [`tokenManager.ts`](apps/api/src/modules/accounts/tokenManager.ts).
- **Paced 7-Day Backfill & Incremental History Sync:**
  - Triggered asynchronously via `POST /accounts/:id/sync` (returns `202 Accepted` immediately) with atomic `syncStatus` locking (`IDLE`, `RUNNING`, `COMPLETED`, `FAILED`) and boot-time recovery for interrupted jobs (`recoverInterruptedImports()`).
  - Imports the last `7` days (`newer_than:7d`) in quota-safe chunks of `150` messages (`5` concurrent fetches, `30s` pause between chunks to respect Gmail's 6,000 quota units/min per-account ceiling), capturing the live `historyId` cursor beforehand and ignoring duplicate `providerMessageId` rows (`skipDuplicates: true`).
  - Incremental change handler ([`handleGmailChange.ts`](apps/api/src/modules/sync/handleGmailChange.ts)) processes `messagesAdded`, `messagesDeleted` (soft-deletes via `deletedAt`), and `labelsAdded`/`labelsRemoved` (read/unread state sync, bounded at 50 label updates per run), and gracefully recovers from expired (`404`) Gmail history cursors.
  - Automatically falls back to **20-second polling** in [`index.ts`](apps/api/src/index.ts) when `PUBSUB_TOPIC` is unset (ideal for local dev).
- **Deterministic Explainable Priority Classifier (`v1.2.2`):**
  - Pure, database-free heuristic engine in [`classifier.ts`](apps/api/src/modules/classification/classifier.ts) scoring every email from `0` to `100` with an itemized JSON explanation (`version`, `score`, `matched[]`, `override?`):
    - **Positive signals:** direct recipient in `To` header (`+25`), non-bulk / missing `List-Unsubscribe` & `List-Id` (`+15`), Gmail `IMPORTANT` label (`+20`), transactional/security keywords (`+30`: OTPs, verification codes, password resets, security/login alerts, debited/credited, payment failed/due, 2-step verification), strong/weak action keywords (`+20` strong like `deadline`, `urgent`, `action required`, `overdue`, `due date`, `expires`; `+10` weak like `payment`, `invoice`, `interview`, `offer`, `reminder`, `submission`; capped at `+30`), and achievement words (`+10` like `congratulations`, `selected`, `shortlisted` only when direct & non-bulk).
    - **Negative signals:** Gmail `CATEGORY_PROMOTIONS` (`-20`), list headers (`-15`), and `no-reply@` / `notifications@` / `alerts@` / `billing@` senders (`-10`).
    - **Transactional Override & Bucketing:** Any transactional/security hit floors score at `70` and forces `IMPORTANT` so bank/OTP alerts from `no-reply@` lists never get buried. Remaining messages map to `PROMOTION` (`CATEGORY_PROMOTIONS` or list headers with score `< 70`), `IMPORTANT` (`>= 70`), `NORMAL` (`40–69`), or `LOW_PRIORITY` (`< 40`).
  - Supports user overrides via `PATCH /emails/:id/feedback` (`MATTERS` → `IMPORTANT`, `NOT_MATTERS` → `LOW_PRIORITY`, or `null` to reset to algorithmic `category`) and offline recomputation via `scripts/reclassify.ts`.
- **Real-Time Pub/Sub Webhooks, Cron Catch-Up & Idempotent Push Ledger:**
  - `POST /gmail/webhook` validates `?token=WEBHOOK_SECRET`, immediately responds `200 OK` (preventing Pub/Sub retries), decodes base64 event payloads, and triggers `handleGmailChange()`.
  - `POST /gmail/catch-up` (authenticated via `x-cron-secret`) runs delta sync across all `CONNECTED` accounts and renews 7-day `users.watch` subscriptions whenever `< 3 days` remain.
  - [`notifier.ts`](apps/api/src/modules/notifications/notifier.ts) dispatches push alerts **only** for newly synced `IMPORTANT` messages received within the last 60 minutes (never initial 7-day backfill), guards every alert with a unique `dedupeKey = alert:<emailId>` row in `NotificationLog` (`P2002` prevents double-alerting), sends high-priority pushes over IPv4-first DNS via `expo-server-sdk` targeting each device's selected `channelId`, and automatically deletes stale tokens returning `DeviceNotRegistered`.

### Mobile App (`apps/mobile`)

- **Dark Charcoal UI & Animated Brand Splash:** Consistent charcoal theme (`#161920`), custom app icons + monochrome Android notification icon, and smooth animated [`SplashOverlay`](apps/mobile/src/components/SplashOverlay.tsx) while `AuthContext` restores JWT sessions from `expo-secure-store`.
- **Unified Auth & Live Server Switcher:** Segmented **Sign In / Create Account** flow in [`LoginScreen.tsx`](apps/mobile/src/screens/LoginScreen.tsx) with password visibility toggle and a collapsible **Server Settings** field persisted in `SecureStore`, allowing instant switching between Render, Northflank, or a local dev server without rebuilding the APK.
- **Minimalist Slide-Out Drawer Navigation (`AppDrawer`):** Clean vector-icon navigation with live unread totals (`Inbox`, `Daily Digest`), category filters (`Important`, `Normal`, `Promotions`, `Low Priority`), per-account filters across connected Gmail inboxes, and `Settings`.
- **Date-Bucketed Inbox (`InboxScreen`):** Groups messages into `Today`, `Yesterday`, `This week`, `Last week`, and `Earlier`; includes a **Focused** header toggle (`IMPORTANT` filter), expandable live header search (`sender`, `subject`, `snippet`), pull-to-refresh, and keyset cursor infinite scroll.
- **Explainable Message Detail (`EmailDetailScreen`):** Displays priority badge, score (`0–100`), sender/recipient metadata, itemized point breakdown per signal (+ transactional override banner if applied), and one-tap **This Matters** / **Doesn't Matter** correction buttons.
- **Daily Digest (`DigestScreen`):** Local-timezone-safe daily summary (`YYYY-MM-DD` without UTC midnight drift) showing **Received Today**, **Unread**, per-category count breakdown, and a **Needs Your Attention** priority list.
- **Connected Accounts & Custom Notification Chimes (`AccountsScreen` + `AlertSoundSection`):**
  - Connect multiple Gmail accounts via in-app Chrome Custom Tabs (`WebBrowser.openBrowserAsync`) and trigger manual background syncs per account.
  - Ships with **3 custom bundled WAV chimes** (*Crystal Chime*, *Dual Pulse*, *Warm Cascade*) configured via `expo-notifications` plugin, plus *Custom Phone Sound* (opens Android Notification Channel Settings via `expo-intent-launcher` so you can pick any `.mp3`/`.wav` on your device) and *System Default*.
  - Features in-app `expo-audio` sound previews, ColorOS/OxygenOS-safe `AudioAttributes` channel registration, backend sync via `GET/PATCH /devices/sound`, a **Test Notification** sender (`POST /notifications/test`), and push notification tap deep-linking straight to `EmailDetail`.

---

## API Endpoints Reference

| Method & Path | Auth | Description |
|---|---|---|
| `GET /health` | None | Liveness probe (`status`, `uptime`) |
| `GET /health/ready` | None | Readiness probe verifying Postgres `SELECT 1` |
| `POST /auth/register` | None | Create user account (when `REGISTRATION_ENABLED=true`) |
| `POST /auth/login` | None | Sign in and receive 30-day JWT |
| `GET /me` | Bearer JWT | Return current authenticated user profile |
| `POST /accounts/google/connect` | Bearer JWT | Generate Google OAuth URL + 64-hex CSRF state |
| `GET /accounts/google/callback` | `state` param | Exchange Google auth code, encrypt refresh token, redirect to `OAUTH_DONE_URL` |
| `GET /oauth/done` | None | Minimal dark HTML confirmation/error landing page |
| `GET /accounts` | Bearer JWT | List connected Gmail accounts and sync metadata |
| `GET /accounts/:id/profile` | Bearer JWT | Verify decrypted token live against Gmail `users.getProfile` |
| `POST /accounts/:id/sync` | Bearer JWT | Start asynchronous 7-day backfill (`202 Accepted`) |
| `GET /accounts/:id/sync/status` | Bearer JWT | Poll sync progress (`syncStatus`, `syncProcessed`, `syncTotal`) |
| `POST /accounts/:id/watch` | Bearer JWT | Register or renew Gmail Pub/Sub `users.watch` manually |
| `GET /emails` | Bearer JWT | Cursor-paginated email list (`accountId`, `category`, `unread`, `q`, `cursor`, `limit`) |
| `GET /emails/summary` | Bearer JWT | Unread totals across `byCategory` and `byAccount` |
| `GET /emails/:id` | Bearer JWT | Single email detail with itemized classification `reason` |
| `PATCH /emails/:id/feedback` | Bearer JWT | Set user feedback (`MATTERS`, `NOT_MATTERS`, or `null`) |
| `GET /digest/today` | Bearer JWT | Today's local-date counts and `IMPORTANT` items |
| `POST /devices` | Bearer JWT | Register/upsert Expo push token (`expoPushToken`, `platform`, `channelId`) |
| `GET /devices/sound` | Bearer JWT | Fetch current device's active notification `channelId` |
| `PATCH /devices/sound` | Bearer JWT | Update device's notification `channelId` |
| `DELETE /devices/:token` | Bearer JWT | Unregister an Expo push token |
| `POST /notifications/test` | Bearer JWT | Send test push notification to user's registered devices |
| `GET /notifications` | Bearer JWT | Inspect `NotificationLog` audit history |
| `POST /gmail/webhook?token=` | `WEBHOOK_SECRET` | Google Cloud Pub/Sub push target (`200` ack + async delta sync) |
| `POST /gmail/catch-up` | `x-cron-secret` | Cron safety-net delta sync + `< 3d` Gmail watch renewal |

---

## Complete Setup & Deployment Procedures

### Procedure 1: Local Development Setup

#### 1. Prerequisites
- **Node.js `>=24`** and **npm**
- **PostgreSQL 14+** (local instance or Neon PostgreSQL)
- **Google Cloud Project** with Gmail API enabled, OAuth 2.0 Web Client credentials, and optionally a Pub/Sub topic granting `Pub/Sub Publisher` to `gmail-api-push@system.gserviceaccount.com`
- **Firebase Project** (Android `google-services.json` + FCM V1 service account for standalone APK push builds)

#### 2. Install Workspace Dependencies
Run from the repository root so npm workspaces hoist dependencies across `apps/api` and `apps/mobile`:
```bash
npm install
```

#### 3. Configure & Start Backend (`apps/api`)
1. Copy the template environment file:
   ```bash
   cp apps/api/.env.example apps/api/.env
   ```
2. Fill in `apps/api/.env` (validated on boot in [`apps/api/src/config/env.ts`](apps/api/src/config/env.ts)):
   - `DATABASE_URL` and `DIRECT_URL` (same connection string for local Postgres; pooled vs unpooled for Neon)
   - `JWT_SECRET` (random 64-character hex string)
   - `TOKEN_ENCRYPTION_KEY`: generate a 32-byte base64 AES key:
     ```bash
     node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
     ```
   - `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`
   - `GOOGLE_REDIRECT_URI=http://localhost:4000/accounts/google/callback`
   - `OAUTH_DONE_URL=http://localhost:4000/oauth/done`
   - Leave `PUBSUB_TOPIC` blank in local dev to automatically enable the **20-second background poller**.
3. Generate Prisma Client, apply migrations, and start dev server:
   ```bash
   npm run db:generate -w apps/api
   npm run db:deploy -w apps/api
   npm run dev -w apps/api
   ```

#### 4. Configure & Run Mobile (`apps/mobile`)
1. Copy environment & Firebase templates:
   ```bash
   cp apps/mobile/.env.example apps/mobile/.env
   cp apps/mobile/google-services.example.json apps/mobile/google-services.json
   ```
2. Set `EXPO_PUBLIC_API_URL` in `apps/mobile/.env` to your API URL (or LAN IP when testing on device) and paste your real Firebase Android config into `apps/mobile/google-services.json`.
3. Start Metro or build a preview APK with EAS:
   ```bash
   npm run mobile
   # or standalone Android APK via EAS:
   cd apps/mobile && npx eas build -p android --profile preview
   ```

---

### Procedure 2: Production Cloud Deployment (Northflank + Render + Neon)

1. **Neon Serverless PostgreSQL:**
   - Copy the **pooled** connection string (`-pooler`) into `DATABASE_URL` and the **direct/unpooled** connection string into `DIRECT_URL` (required by `directUrl = env("DIRECT_URL")` in [`schema.prisma`](apps/api/prisma/schema.prisma) for `prisma migrate deploy`).
2. **Google Cloud Console (OAuth + Pub/Sub):**
   - Create an **OAuth 2.0 Web Application Client** and add `https://inboxzero-ajgw.onrender.com/accounts/google/callback` under **Authorised redirect URIs** (Render hosts the callback because Google rejects `*.code.run` domains).
   - For beta access, open **Google Auth Platform → Audience → Test users** in the project that owns the OAuth client set in `GOOGLE_CLIENT_ID`. With the app set to **External / Testing**, add each tester's Gmail address. A Google `403: access_denied` page that mentions approved testers means the selected Google account needs test access. After saving, have the tester reopen **Connect Gmail Account** and choose that address. Google expires these Gmail grants after seven days. See [Google's OAuth audience guide](https://support.google.com/cloud/answer/15549945?hl=en).
   - For public Gmail connections, confirm that **Clients** lists the exact OAuth client ID used by both Northflank and Render. In that client's project, use **External / In production** under **Audience**. If a new user still sees a testers-only 403, compare the `client_id` in the failing Google authorization URL with the client ID in the console.
   - Use a domain you control and verify its **Domain property** in Google Search Console with a DNS TXT record. Connect the domain to the public InboxZero API on Northflank or Render, then set `PUBLIC_SUPPORT_EMAIL` on that service to a monitored inbox for privacy and deletion requests. This enables the public homepage at `/` and privacy policy at `/privacy`. Link both under **Branding**. See [Google's domain verification instructions](https://support.google.com/cloud/answer/13804266?hl=en).
   - Register `https://<verified-host>/accounts/google/callback` on the existing OAuth client before updating `GOOGLE_REDIRECT_URI` on both API deployments. Set `OAUTH_DONE_URL` to `https://<verified-host>/oauth/done`. Test Gmail consent and sync on the verified host before removing the old Render redirect URI and authorised domain. Keep the same OAuth client for the cutover.
   - Declare `https://www.googleapis.com/auth/gmail.readonly` under **Data Access**. After publishing the verified branding, submit the scope in **Verification Center** with a demo of Gmail consent, inbox sync, and triage. InboxZero stores subjects and snippets on a server, so Google's restricted-scope review requires a security assessment. See [restricted-scope verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification).
   - In the demo, use a test mailbox and show **Connect Gmail Account**, the Google consent screen and client ID, the first sync, and how the app displays inbox priorities. Explain that InboxZero uses read-only access for Gmail's date-filtered inbox queries and message previews, then uses Gmail history to keep the inbox current.
   - Create a Pub/Sub topic, grant `gmail-api-push@system.gserviceaccount.com` the **Pub/Sub Publisher** role on that topic, and add a **Push Subscription** pointing to:
     `https://p01--ammar-inboxzero--7grkzlx6cb65.code.run/gmail/webhook?token=<WEBHOOK_SECRET>`
3. **Primary Always-On API (Northflank):**
   - Connect GitHub repo (`main` branch) using root [`Dockerfile`](Dockerfile) on HTTP port `4000` (builds pruned `@inboxzero/api` dependencies, runs `prisma generate`, executes `npm run db:deploy -w apps/api && npm run start -w apps/api`).
   - Set environment variables: `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`, `TOKEN_ENCRYPTION_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI=https://inboxzero-ajgw.onrender.com/accounts/google/callback`, `OAUTH_DONE_URL=https://inboxzero-ajgw.onrender.com/oauth/done`, `PUBSUB_TOPIC`, `WEBHOOK_SECRET`, `CRON_SECRET`.
4. **OAuth Redirect Relay (Render):**
   - Deploy `apps/api` using the **exact same** `DATABASE_URL`, `DIRECT_URL`, `TOKEN_ENCRYPTION_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI=https://inboxzero-ajgw.onrender.com/accounts/google/callback`, and `OAUTH_DONE_URL=https://inboxzero-ajgw.onrender.com/oauth/done`.
5. **External Scheduler (`cron-job.org`):**
   - Configure a recurring `POST` request to `https://p01--ammar-inboxzero--7grkzlx6cb65.code.run/gmail/catch-up` with header `x-cron-secret: <CRON_SECRET>` so Gmail watches auto-renew before 7-day expiry and any missed deltas are healed.

---

### Procedure 3: End-to-End Runtime Flow

1. **Account & Push Registration:** User signs up/signs in (`POST /auth/register` or `/auth/login`), receives a JWT stored in `expo-secure-store`, and automatically registers their Android notification channels + Expo Push Token (`POST /devices`).
2. **Gmail OAuth Linking:** Tapping **Connect Gmail Account** requests an auth URL from Northflank (`POST /accounts/google/connect`), opens Chrome Custom Tabs to Google consent, redirects back to Render's `/accounts/google/callback`, encrypts the refresh token with AES-256-GCM into Neon DB, and opens `/oauth/done`.
3. **Initial 7-Day Backfill & Watch Setup:** Tapping **Sync** (`POST /accounts/:id/sync`) imports and scores up to 7 days of inbox mail silently (no notification spam). `POST /accounts/:id/watch` or `/gmail/catch-up` activates Gmail push watching.
4. **Instant Triage & Alert Delivery:** When a new email arrives in Gmail, Google Cloud Pub/Sub pushes to Northflank `/gmail/webhook` → `handleGmailChange()` fetches the delta message, runs `classify()`, stores the score + breakdown in Postgres, checks `displayCategory === "IMPORTANT"` and the 60-minute freshness window, claims `alert:<emailId>` in `NotificationLog`, and dispatches an Expo/FCM push on the device's selected chime channel (`inboxzero_chime`, `inboxzero_pulse`, `inboxzero_cascade`, `inboxzero_custom`, or `default`). Tapping the notification opens `EmailDetail` directly.

---

## Android APK Installation

- **APK Download Link:** [`InboxZero-v1.0.0.apk` (EAS Internal Preview, ~79.2 MB)](https://expo.dev/artifacts/eas/EyOYarwXWq8reCeEMHaVLOZkALbq20jK67u3xpmTz04.apk)
- **GitHub Tag Link:** [`v1.0.0` on GitHub Tags](https://github.com/Ammar-Meman/InboxZero/tags)
- **Android Package:** `com.inboxzero.app` (expires on EAS CDN: `2026-12-13`)

### Install & Connect Steps
1. Open the APK link on Android and install `InboxZero` (allow **"Install unknown apps"** if prompted).
2. Allow **Notifications** permission when prompted so custom alert channels are created cleanly.
3. On the **Login** screen, tap **`Server: ...`** at the bottom, replace the default URL with the always-on **Northflank** endpoint:
   ```text
   https://p01--ammar-inboxzero--7grkzlx6cb65.code.run
   ```
   *(If left on `https://inboxzero-ajgw.onrender.com`, initial requests may wait ~30–60s for Render's free instance to wake.)*
4. Switch to **Create Account** (or **Sign In**), enter your credentials, then open the top-left **Drawer → Settings → Connect Gmail Account**, complete Google consent, pick your **Notification Sound**, and test with **Send Test Notification**.

---

## Maintenance Scripts & Documentation

Run utility scripts from `apps/api` (`cd apps/api && npx tsx scripts/<script>.ts`):

| Script | Purpose |
|---|---|
| `scripts/crypto-check.ts` | Proves AES-256-GCM encryption/decryption & rejects wrong-AAD ciphertext tampering |
| `scripts/reclassify.ts` | Re-runs classifier over existing DB rows without Gmail API calls (preserves manual `feedback`) |
| `scripts/history-probe.ts` | Inspects live Gmail `users.history.list` responses for a connected email account |
| `scripts/notify-check.ts` | Proves `NotificationLog` `dedupeKey` idempotency against duplicate sends |
| `scripts/mobile-api-check.ts` | End-to-end API smoke check for mobile client endpoints |
| `scripts/set-user-password.ts` | Resets a user's bcrypt password hash directly in Postgres |
| `scripts/migrate-user.ts` | Updates a user's email address in Postgres |
| `scripts/upload-fcm-v1.ts` | Automates uploading Firebase FCM V1 credentials to EAS |

Further project docs:
- [Architecture Decision Records (`docs/decisions.md`)](docs/decisions.md)
- [Engineering Milestone Log (`PROGRESS.md`)](PROGRESS.md)
