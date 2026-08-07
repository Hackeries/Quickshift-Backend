# QuickShift Backend — Production Readiness

This document is the go-live checklist. It separates **what the code already handles** from
**what requires your inputs** (credentials, business numbers, infrastructure). Nothing below
invents a statutory or business number — those are yours to set.

## 1. Blocking items (must be done before real traffic)

### 1.1 Confirm the settlement formula
`src/settlement/services/settlement-calculator.service.ts` computes driver earnings using a
documented composition (driver earns pre-coupon service + pass-through − commission − TDS; GST
excluded). Confirm this against Master Spec §6/§7. It is one pure, unit-tested function — a
change here is localized and safe.

### 1.2 Set the deferred numbers (all configurable, all default to zero/safe)
- **TDS rate** — from your CA (194C/194O). Set `tds_rate_pct` via `PUT /admin/company-settings`.
- **E-way threshold(s)** — `eway_threshold` (default ₹50,000, the standard inter-state figure;
  intra-state varies by state).
- **Cancellation fees** — `cancel_assigned_fee[_pct]`, `cancel_dispatched_fee[_pct]`,
  `cancellation_free_window_seconds`.
- **Rate cards + commission** — publish a real pricing version and commission rules.
- **Company legal fields** — GSTIN, legal name, invoice prefix, company state code.

### 1.3 Secrets & identity (enforced by the production preflight — the app won't boot otherwise)
- `AUTH_IDENTITY_PROVIDER=firebase` (the `local` dev stub must be OFF).
- Strong 32+ char random values for `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`,
  `JWT_APP_ACCESS_SECRET`, `JWT_APP_REFRESH_SECRET`.
- `CORS_ORIGINS` set to your explicit app origins (no `*`).
- `BOOTSTRAP_ADMIN_PASSWORD` rotated from the default.
- `PAYMENTS_WEBHOOK_SECRET` set if `PAYMENTS_MODE=live`.

## 2. Seams to wire to real providers (each is a single-file change)
| Seam | File | Wire to |
|---|---|---|
| Identity | `src/auth/identity/firebase-identity.provider.ts` | Firebase Admin SDK |
| Distance/geocoding | `src/booking/services/distance.service.ts`, `geocoding.service.ts` | Google Maps APIs |
| Push | `src/notifications/services/push.provider.ts` | FCM / APNs |
| Payment gateway | `src/payments/services/payment-gateway.provider.ts` | Razorpay / Cashfree SDK |
| E-way generation | `src/compliance/services/compliance.service.ts` | NIC / GSP API (consignor-provided works today) |

**Server-side distance is a pricing-integrity item**, not just a nicety: today distance is
client-supplied. Wire `DistanceService` to compute it server-side at quote time and cache in
Redis (keyed by rounded coordinates) to control API cost.

## 3. Infrastructure
- Managed Postgres **with PostGIS**, managed Redis. Do NOT auto-sync schema — run
  `npm run migration:run` as a deploy step (CI already lints → builds → migrates → tests).
- **Automated DB backups with a tested restore.** You hold a financial ledger; losing it is
  existential.
- API containerized behind TLS + a load balancer. Run the full stack with
  `docker compose --profile full up -d`, or (recommended) your orchestrator of choice.
- Local dev: `docker compose up -d` brings up only postgres + redis; run the API with
  `npm run start:dev`.

## 4. Observability & alerting
pino + request IDs are in place — ship them (CloudWatch/Grafana/Datadog) and add Sentry. Alert
on the four failures that map to real harm:
1. Settlement listener failures — a driver was not paid.
2. Payment webhook failures / signature rejections — money in limbo or an attack.
3. Dispatch queue depth — bookings are not being offered.
4. **Nightly wallet reconciliation mismatch** — an accounting bug (see `ReconciliationJob`).

## 5. Pre-launch validation
- Run the full e2e suite against a staging stack (real Postgres/Redis, Firebase test project,
  Razorpay test mode): `npm run test:e2e`.
- Security pass: auth-endpoint rate limits, S3 presigned-URL upload for `docKey` fields,
  runtime dependency review.
- **Pilot**: one city, a handful of KYC-verified drivers, real low-volume bookings, before wide
  launch. The pilot tests the one thing no suite can — real people behaving unexpectedly.

## 6. Payment flow (as built)
1. Customer confirms a booking → `POST /bookings/:id/payment/order` returns the gateway order id.
2. Customer completes payment client-side with the gateway SDK.
3. Gateway calls `POST /payments/webhook` → signature verified → order captured (idempotent) →
   booking `payment_status = paid`.
4. Cancelling a paid booking auto-refunds via the refund listener.
5. Driver payouts: `POST /admin/drivers/:id/payout` debits the wallet and records intent; wire
   the gateway `payout()` seam for real bank/UPI disbursement.
