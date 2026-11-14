# Decisions

## Template
## YYYY-MM-DD - Title
Chosen because: ...
Reversible if: ...

## 2026-11-14 - PostgreSQL over MongoDB
Chosen because: accounts, emails and notifications are relational; the duplicate-import guard is a unique constraint, which MongoDB makes awkward.
Reversible if: the schema stops being relational.

## 2026-11-14 - Modular monolith, npm workspaces
Chosen because: one deployable, one lockfile, and `apps/*` leaves room for the Expo app without a second repo.
Reversible if: the mobile app needs its own release cadence.

## 2026-11-14 - One 30-day JWT, no refresh token
Chosen because: single user, and the assignment deadline does not justify an interceptor plus a refresh endpoint.
Reversible if: this ever has more than one user.
