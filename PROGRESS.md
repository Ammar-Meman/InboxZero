# Progress

## Phase 1 - Backend Foundation (2026-11-14)

- [x] `GET /health` 200, `GET /health/ready` 200 (up) / 503 (down)
- [x] Register 201, duplicate 409, login 200, `/me` 200/401
- [x] Consistent JSON error envelope (404, 400 validation, 400 malformed JSON)
- [x] bcrypt password hashing (`$2b$12$`), timezone-aware timestamps (`Timestamptz(3)`)
- [x] PostgreSQL persistence across restarts

## Phase 2 - Multi-Account Gmail OAuth & Token Vault (2026-11-14–16)

- [x] Consent URL with `access_type=offline`, `prompt=select_account consent`, 64-hex CSRF state
- [x] Atomic callback consuming state once (`updateMany` where `usedAt IS NULL`)
- [x] AES-256-GCM encrypted token vault bound with account AAD (`scripts/crypto-check.ts`)
- [x] Two Gmail accounts connected (`CONNECTED`) and verified against Gmail `users.getProfile`

## Phase 3 - Paced Import, Priority Classifier & Emails API (2026-11-17)

- [x] `POST /accounts/:id/sync` returns 202 immediately; background import runs asynchronously
- [x] Paced 7-day INBOX import respecting Gmail quota (150 fetches / 30 s pause)
- [x] Duplicate-safe upserts (`unique (accountId, providerMessageId)`) & atomic sync locking
- [x] Rule-based priority classifier with transactional & security overrides
- [x] `GET /emails` with category, account, unread, and search (`q`) filters + keyset cursor pagination
- [x] `GET /emails/:id`, `PATCH /emails/:id/feedback`, `GET /emails/summary`, `GET /digest/today`
- [x] Boot recovery marking interrupted `RUNNING` sync jobs as `FAILED`

### Notes
- Avoided UTC day drift in Daily Digest by formatting dates from local calendar parts instead of `.toISOString().slice(0, 10)`.
- Refactored classifier phrase weights (`v1.1`–`v1.2.2`) so account-security alerts and direct personal invitations/deadlines clear the `70` threshold reliably, while `scripts/reclassify.ts` recomputes scores offline.

## Phase 4 - Real-Time Gmail Pub/Sub & Push Ledger (2026-11-18–21)

- [x] Fixed `gmail.users.history.list` query param encoding (`.join(",")` on `fields` while repeating `historyTypes`)
- [x] `POST /gmail/webhook` verifying `WEBHOOK_SECRET` query token and returning 200 immediately
- [x] `POST /gmail/catch-up` protected by `CRON_SECRET` to sync deltas and renew `< 3d` watches
- [x] `DeviceToken` and `NotificationLog` schema with unique `dedupeKey = alert:<emailId>` ledger guard
- [x] Expo Push dispatch (`POST /devices`, `DELETE /devices/:token`, `POST /notifications/test`) with automatic `DeviceNotRegistered` token pruning

## Phase 5 - Expo Mobile App & FCM Integration (2026-11-19–24)

- [x] Scaffolded `apps/mobile` using Expo SDK 58 + React Navigation + TypeScript
- [x] 30-day JWT session hydration via `expo-secure-store` & Sign In / Sign Up UI with runtime server config
- [x] `InboxScreen`, `EmailDetailScreen` (signal score breakdown + 1-tap feedback), `DigestScreen`, and `AccountsScreen`
- [x] Deep-linking from push notification tap directly into email detail
- [x] Configured `eas.json` preview APK profile (`usesCleartextTraffic` enabled for local dev/LAN)
- [x] Linked Firebase Cloud Messaging (FCM V1) service account credentials for standalone push delivery

## Phase 6 - Drawer Redesign, Custom Chimes & Brand Splash (2026-11-25–29)

- [x] Replaced bottom tabs with dark charcoal minimalist Drawer navigation (`AppDrawer`, zero-emoji `Ionicons` UI)
- [x] Added date-grouped Inbox sections (`Today`, `Yesterday`, `This Week`, etc.), Focused toggle, live header search, and per-category unread counters via `GET /emails/summary`
- [x] Redesigned `LoginScreen` to match dark charcoal theme with Sign In / Create Account segmented toggle
- [x] Generated 3 distinct notification chimes (`inboxzero_chime.wav`, `inboxzero_pulse.wav`, `inboxzero_cascade.wav`), bundled via `expo-notifications` config plugin + `expo-audio` in-app previews
- [x] Added per-device `channelId` persistence (`GET/PATCH /devices/sound`), ColorOS/OxygenOS `AudioAttributes` NPE fix, and Android notification channel settings launcher
- [x] Finalized brand app icon, adaptive icon, monochrome status-bar notification silhouette, and animated `SplashOverlay` over native `expo-splash-screen`
- [x] Enforced IPv4 DNS resolution priority in backend API entrypoint for reliable Expo push delivery
