# QuickShift — Backend (quickshift-backend)

## What this repo is
The backend API for the QuickShift construction & heavy-material logistics marketplace. It owns ALL business logic — fares, compatibility, state machine, settlement, compliance. The three apps only render what this returns.

## Source of truth (read before coding)
- /docs/QuickShift-Master-Specification.md   ← business rules; when in doubt, THIS wins
- /docs/QuickShift-Conformance-Audit.md      ← mistakes to NOT repeat
- /docs/QuickShift-01-Backend-Prompt.md      ← the build brief + 13 milestones, in order

## Stack (locked — do not substitute)
NestJS (modular, DI) · PostgreSQL + PostGIS · Redis + BullMQ · Socket.IO · JWT + phone OTP · Google Maps · FCM/APNs · AWS S3 (signed URLs) · Razorpay/PhonePe/Cashfree · Docker + docker-compose.

## Non-negotiables
- No dummy data. Pricing/commission default to 0; a Super Admin publishes them (`RATES_NOT_CONFIGURED` guard).
- Fail closed on money & compliance. If a rule can't be evaluated, block with a clear machine-readable error code. Never guess in the platform's favour.
- Immutability: pricing is versioned and snapshotted onto every quote/booking; booking transitions, wallet moves, settlement, and config changes are append-only ledger/audit rows.
- Provider abstractions from day one (Maps, SMS/OTP, Push, Payments, GSTN e-way), swappable by env, with safe local defaults so dev never blocks on external credentials.
- E-way logic keys off DECLARED GOODS VALUE, not the fare. Auto-suspend covers Insurance, PUC, FC, and permit. Weight surcharge is actually applied. Cancellation charges both sides.

## How to work
- One milestone at a time, in the order in the prompt. Never "build the whole backend."
- For each milestone: give a step-by-step plan first, NO code. Wait for my approval. Then build only that milestone and stop.
- Never invent a pricing, commission, or compliance number. If it isn't in the Master Spec, ask me.
- If the prompt seems to conflict with the Master Spec, point it out and ask — don't silently pick one.
- Commit after each milestone. Write tests for the fare engine, compatibility matrix, expiry/auto-suspend, state machine, dispatch, settlement/TDS.
