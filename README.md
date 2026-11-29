# InboxZero

Personal priority email triage for multiple Gmail accounts — one deterministic importance score per email, instant real-time push alerts only when an email actually matters, customizable notification chimes on Android, and a minimalist dark mobile client.

## Architecture

InboxZero is organized as an npm workspaces monorepo (`apps/*`):

- **`apps/api`** — Express 5 + TypeScript + Prisma + PostgreSQL backend service handling JWT auth, AES-256-GCM Gmail token encryption, incremental Gmail history sync, explainable email classification, Google Cloud Pub/Sub webhooks, and Expo/FCM push alerts.
- **`apps/mobile`** — Expo (SDK 58) + React Native + TypeScript Android application using React Navigation Drawer, `expo-secure-store`, `expo-notifications`, `expo-audio`, and `expo-splash-screen`.

```
InboxZero/
├── apps/
│   ├── api/                 # Express + Prisma + PostgreSQL REST API & Pub/Sub worker
│   │   ├── prisma/          # PostgreSQL schema & migrations
│   │   ├── scripts/         # Utility scripts (crypto check, reclassify, diagnostics)
│   │   └── src/
│   │       ├── config/      # Zod-validated environment configuration
│   │       ├── lib/         # Crypto vault, Gmail client, Prisma client, logger
│   │       ├── middleware/  # JWT auth, request ID, structured error handler
│   │       └── modules/     # auth, accounts, sync, classification, emails, gmail, notifications
│   └── mobile/              # Expo React Native Android client
│       ├── assets/          # Brand logo, adaptive/notification icons, bundled WAV chimes
│       └── src/
│           ├── components/  # AppDrawer, TopBar, EmailCard, AlertSoundSection, SplashOverlay
│           ├── context/     # AuthContext (JWT hydration & auth state)
│           ├── lib/         # API client, dark theme tokens, notification channels
│           ├── navigation/  # Drawer + native stack routing & notification deep links
│           └── screens/     # Login, Inbox, Digest, EmailDetail, Accounts & Settings
├── docs/                    # Architecture decision records
└── package.json             # Monorepo workspace scripts
```

---

## Key Features

### Backend (`apps/api`)
- **Multi-Account Gmail OAuth & Token Vault:** Connect multiple Gmail accounts (`gmail.readonly`); refresh/access tokens are encrypted at rest with AES-256-GCM bound to per-account AAD.
- **Paced 7-Day Backfill + Atomic Sync Locks:** Cursor-safe imports respecting Gmail API rate limits, duplicate-free message upserts, and boot-time recovery for interrupted sync jobs.
- **Deterministic Priority Classifier:** Scores messages into `IMPORTANT`, `NORMAL`, `PROMOTION`, or `LOW_PRIORITY` with itemized reasons (`matched` signals & transactional/security overrides) plus user feedback (`MATTERS` / `NOT_MATTERS`).
- **Real-Time Gmail Pub/Sub + Cron Catch-Up:** Receives push notifications on `POST /gmail/webhook`, fetches delta history, scores new mail, and renews 7-day `users.watch` subscriptions via `POST /gmail/catch-up`.
- **Idempotent Push Ledger:** `NotificationLog` enforces a unique `dedupeKey` per email before dispatching to registered Expo/FCM device tokens and automatically removes dead tokens.
- **Per-Device Sound Channels:** Stores each device's chosen Android `channelId` (`GET/PATCH /devices/sound`) and routes push alerts to the matching channel.

### Mobile App (`apps/mobile`)
- **Minimalist Dark Drawer UI:** Clean charcoal palette with vector icons, slide-out navigation drawer, category/account unread counters, Focused toggle, live inbox search, and date-bucketed email sections.
- **Explainable Email Detail:** Shows full classifier signal point breakdown and one-tap importance feedback.
- **Daily Digest:** Daily unread summary grouped by category with an action list for high-priority mail.
- **Custom Alert Chimes:** Includes 3 bundled notification chimes (*Crystal Chime*, *Dual Pulse*, *Warm Cascade*) with in-app `expo-audio` previews, system OS custom sound channel launcher, and persistent backend sync.
- **Brand Logo & Animated Splash Screen:** Custom vector-style InboxZero icon, monochrome Android notification silhouette, and smooth native-to-JS splash transition.

---

## Tech Stack

| Layer | Technologies |
|---|---|
| Backend | Node.js (>=24), Express 5, TypeScript, Zod, Pino, `tsx` |
| Database | PostgreSQL, Prisma ORM 6 |
| Security | JWT (`jsonwebtoken`), `bcryptjs`, AES-256-GCM (`node:crypto`), Helmet |
| Mobile | Expo SDK 58, React Native 0.88, React Navigation, `expo-notifications`, `expo-audio`, `expo-secure-store` |
| Cloud / Push | Gmail REST API, Google Cloud Pub/Sub, Firebase Cloud Messaging (FCM V1), Expo Push API |

---

## Getting Started (Local Development)

### 1. Prerequisites
- **Node.js `>=24`** and **npm**
- **PostgreSQL 14+** running locally (or managed Postgres)
- **Google Cloud Project** with Gmail API enabled, OAuth 2.0 Web Client credentials, and a Pub/Sub topic granting publisher permission to `gmail-api-push@system.gserviceaccount.com`
- **Firebase Project** (Android `google-services.json` + FCM V1 Service Account key for EAS push builds)

### 2. Install Workspace Dependencies
Run from the repository root so npm workspaces hoist dependencies properly:
```bash
npm install
```

### 3. Configure Backend Environment (`apps/api/.env`)
Copy the example file and fill in your credentials (`.env` is gitignored):
```bash
cp apps/api/.env.example apps/api/.env
```
Key variables (validated at startup in [`apps/api/src/config/env.ts`](apps/api/src/config/env.ts)):
- `DATABASE_URL` — PostgreSQL connection URL
- `JWT_SECRET` — Random 64-character hex secret
- `TOKEN_ENCRYPTION_KEY` — Base64-encoded 32-byte key (`node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`)
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `OAUTH_DONE_URL`
- `PUBSUB_TOPIC`, `WEBHOOK_SECRET`, `CRON_SECRET`

Generate Prisma client and apply migrations:
```bash
npm run db:generate -w apps/api
npm run db:deploy -w apps/api
npm run dev -w apps/api
```

### 4. Configure Mobile Environment (`apps/mobile`)
1. Copy the mobile env template and set your backend URL (`.env` is gitignored):
   ```bash
   cp apps/mobile/.env.example apps/mobile/.env
   ```
   Set `EXPO_PUBLIC_API_URL` in `apps/mobile/.env` to your API URL (e.g., `https://your-api-domain` or local LAN URL).
2. Add your own Android Firebase config (gitignored):
   ```bash
   cp apps/mobile/google-services.example.json apps/mobile/google-services.json
   ```
   Replace the placeholder values in `apps/mobile/google-services.json` with your Firebase project config before running an EAS build (`npx eas build -p android --profile preview`).

---

## Production Deployment

InboxZero backend (`apps/api`) runs live on **Render** backed by **Neon PostgreSQL**:
- **Live Backend API URL:** `https://inboxzero-ajgw.onrender.com`
- **Health Checks:** [`/health`](https://inboxzero-ajgw.onrender.com/health) (liveness) and [`/health/ready`](https://inboxzero-ajgw.onrender.com/health/ready) (Postgres readiness)

Deployment summary:
1. Build and start from repo root:
   ```bash
   npm ci --include=dev && npm run db:generate -w apps/api && npm run typecheck -w apps/api
   npm run db:deploy -w apps/api && npm run start -w apps/api
   ```
2. Configure `DATABASE_URL` (pooled Neon string) + `DIRECT_URL` (unpooled Neon string for Prisma migrations), OAuth callback (`https://inboxzero-ajgw.onrender.com/accounts/google/callback`), and Pub/Sub webhook (`https://inboxzero-ajgw.onrender.com/gmail/webhook`).
3. Schedule external cron jobs (`cron-job.org`) for `/health` keep-alive and `POST /gmail/catch-up` (every 12 hours with `x-cron-secret`) to renew 7-day Gmail push watches.

---

## Android APK

- **Latest Android APK (Preview Build):** https://expo.dev/artifacts/eas/8skae6e0FB5FwfQeyAyF0w_d4KagZykwPUUPu-T4jic.apk
- **Live Server URL (for Login -> Server settings if prompted):** `https://inboxzero-ajgw.onrender.com`

Install steps:
1. Download the `.apk` on an Android device (allow installs from unknown sources if prompted).
2. Open **InboxZero** -> tap **Server** below the sign-in card if needed and confirm `https://inboxzero-ajgw.onrender.com` is set, then create an account or sign in.
