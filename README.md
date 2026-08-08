# QuickShift — Backend (`quickshift-backend`)

The backend API for the QuickShift construction & heavy-material logistics marketplace.
It owns **all** business logic — fares, compatibility, the booking state machine,
settlement, and compliance. The three client apps (Customer, Driver, Admin) only render
what this API returns.

> Source of truth for behaviour: `/docs/QuickShift-Master-Specification.md`. When anything
> conflicts, the Master Spec wins.

---

## Status

Built milestone-by-milestone in the order defined in
`/docs/QuickShift-01-Backend-Prompt.md`.

- ✅ **Milestone 1 — Foundation**
- ✅ **Milestone 2 — Auth & RBAC**
- ✅ **Milestone 3 — Catalog & config**
- ✅ **Milestone 4 — Pricing & fare engine**
- ✅ **Milestone 5 — Compatibility & booking creation**
- ✅ **Milestone 6 — Booking state machine + audit** (this milestone)
- ✅ **Milestone 7 — Realtime & dispatch**
- ✅ **Milestone 8 — Wallet, settlement & TDS**
- ✅ **Milestone 9 — Verification, cancellation & claims**
- ✅ **Milestone 10 — Compliance (e-way, permit, GST invoicing)**
- ✅ **Milestone 11 — Quotation, ratings, fleet, notifications**
- ✅ **Milestone 12 — Admin support & analytics**
- ✅ **Milestone 13 — KYC verification, expiry jobs & contract freeze** (this milestone)

**All 13 milestones complete.**

Each milestone is planned, reviewed, built, and tested before the next begins.

---

## Stack (locked — per Master Spec §8)

NestJS · PostgreSQL + **PostGIS** · Redis (+ BullMQ, from M7) · Socket.IO (from M7) ·
Firebase Phone Auth for app users (from M2) · Google Maps · FCM/APNs · AWS S3 (signed
URLs) · Razorpay/PhonePe/Cashfree · Docker + docker-compose.

TypeORM is the ORM (explicit migrations, `synchronize: false` everywhere; native PostGIS
support for the M7 nearest-driver query).

---

## Prerequisites

- Node.js 22 LTS
- Docker + Docker Compose (for local Postgres/PostGIS + Redis)

---

## Quick start (local, with docker-compose)

```bash
cp .env.example .env            # dev defaults already match docker-compose
docker-compose up -d postgres redis
npm ci
npm run migration:run           # enables uuid-ossp + postgis, creates tables
npm run start:dev
```

Then:

- API base: `http://localhost:3000/api/v1`
- OpenAPI / Swagger UI: `http://localhost:3000/api/docs`
- Liveness: `GET http://localhost:3000/api/v1/health/live`
- Readiness (DB + PostGIS + Redis): `GET http://localhost:3000/api/v1/health`

Or run the whole stack (API included) in containers:

```bash
docker-compose up --build
docker-compose run --rm api npm run migration:run
```

---

## Environment variables

Full list with dev defaults in [`.env.example`](./.env.example). Highlights:

| Variable | Purpose | Dev default |
|---|---|---|
| `NODE_ENV` | `development` \| `test` \| `production` | `development` |
| `PORT` | HTTP port | `3000` |
| `DB_HOST/PORT/USERNAME/PASSWORD/NAME` | Postgres + PostGIS | matches docker-compose |
| `REDIS_HOST/PORT/PASSWORD` | Redis (throttler now; BullMQ/realtime later) | `localhost:6379` |
| `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` | Admin auth (used in M2) | insecure `dev-…` defaults |
| `RATE_LIMIT_TTL_SECONDS` / `RATE_LIMIT_MAX` | Global rate limit | `60s` / `120` |
| `IDEMPOTENCY_TTL_HOURS` | Idempotency record retention | `24` |
| `PAYMENTS_PROVIDER` | `local` \| `razorpay` \| `phonepe` \| `cashfree` | `local` |

**Fail-closed configuration.** In `production`, DB credentials and JWT secrets are
**required** and the app aborts boot if they are missing. It also refuses to start if the
insecure `dev-` JWT secrets are used in production. In development every external provider
(Firebase, Maps, FCM, S3, payments, GSTN) is optional and backed by a safe local default,
so development never blocks on external credentials.

---

## Provider abstraction philosophy

Per the build brief's non-negotiables, every external dependency is (or will be) behind a
swappable interface with a safe local default:

- **SMS/OTP → Firebase Phone Auth** (M2): local dev provider accepts a stubbed token so no
  Firebase credentials are needed to develop; production verifies real Firebase ID tokens.
- **Maps, Push (FCM/APNs), Payments, GSTN e-way, S3** arrive in their milestones, each with
  a `local` default provider selectable by env config.

Milestone 1 establishes the pattern (config validation, typed config, DI modules); the
concrete providers land where the spec introduces them.

---

## Migrations

Schema changes only ever go through explicit, versioned migrations — there is no
auto-synchronise path, even in development.

```bash
npm run migration:run          # apply pending migrations
npm run migration:revert       # roll back the last migration
npm run migration:generate -- src/database/migrations/<Name>   # diff entities → migration
npm run migration:create -- src/database/migrations/<Name>     # empty migration
```

Current migrations:

1. `EnableExtensions` — `uuid-ossp` (UUID PKs) + `postgis` (geospatial, M7).
2. `CreateIdempotencyKeys` — the idempotency store.

---

## Tests

```bash
npm test            # unit tests (no external services needed)
npm run test:cov    # unit tests with coverage
npm run test:e2e    # end-to-end — requires Postgres(+PostGIS) + Redis + migrations applied
```

Unit tests cover the idempotency decision logic, the global error-envelope filter, and
env validation. The e2e suite boots the app and checks health, request-id propagation, the
error envelope, and idempotency replay/conflict against live Postgres + Redis.

CI (`.github/workflows/ci.yml`) runs lint → build → migrate → unit → e2e against Postgres
(PostGIS) and Redis service containers on every push and PR.

---

## Platform conventions (established in Milestone 1)

- **API shape:** everything under `/api/v1` (URI-versioned; `/v2` possible later).
- **Error envelope:** every failure returns
  `{ "error": { "code", "message", "details?", "requestId", "timestamp", "path" } }`.
  `code` is a stable machine-readable string the apps switch on — see
  `src/common/errors/error-codes.ts`. Internal errors never leak stack traces or SQL.
- **Request id:** inbound `X-Request-Id` is reused or a UUID is generated, echoed on the
  response, attached to every log line, and available anywhere via `getRequestId()`.
- **Idempotency:** state-changing endpoints marked `@Idempotent()` require an
  `Idempotency-Key` header. Retries with the same key + body replay the original response;
  reuse with a different body returns `IDEMPOTENCY_CONFLICT`; an in-flight duplicate returns
  `IDEMPOTENCY_IN_PROGRESS`. Backed by Postgres so a cache flush can't cause a double action.
- **Base entity:** UUID PK, `created_at` / `updated_at` (timestamptz), `deleted_at`
  soft-delete.
- **Security:** helmet, CORS allowlist, Redis-backed rate limiting, body-size limits, and a
  strict global `ValidationPipe` (unknown fields rejected).

## Auth & RBAC (Milestone 2)

Two separate token audiences that can never cross:

- **App users (Customer / Driver)** log in with an OTP identity token.
  `POST /api/v1/auth/app/login` with `{ identityToken, role? }`. In dev the identity
  provider is a local stub — pass `"dev:+919999999999"` (no Firebase needed). In prod
  (`AUTH_IDENTITY_PROVIDER=firebase`) it's a Firebase ID token the app obtains after the
  OTP exchange. `role` (customer|driver) is required on first login; one role per phone.
- **Admins (Super Admin / Ops / Finance)** log in with email + password
  (`POST /api/v1/auth/admin/login`), argon2id-hashed, with Redis-backed brute-force
  lockout.

Sessions use short-lived access JWTs (15m) + rotating refresh JWTs (30d). Every refresh
rotates the token; **reusing a rotated/revoked refresh token revokes the entire family**
(reuse detection). Access tokens are audience-scoped and signed with per-audience secrets —
an app token on an admin route is rejected with `TOKEN_AUDIENCE_MISMATCH`, and the guard
re-checks the subject's live status so a suspended account is stopped even with a valid
token.

RBAC is enforced server-side by `@Roles(...)` + `RolesGuard`. Admin management
(`/api/v1/admin/admins`) and the audit read (`/api/v1/admin/audit-logs`) are **Super Admin
only** — an Ops or Finance token is rejected at the API, not merely hidden. Every sensitive
action writes an append-only `audit_logs` row.

**First login:** the seed migration creates a bootstrap Super Admin from
`BOOTSTRAP_ADMIN_EMAIL` / `BOOTSTRAP_ADMIN_PASSWORD` (change the password immediately;
the account is flagged `must_change_password`).

Key auth endpoints: `/auth/app/{login,refresh,logout}`, `/auth/admin/{login,refresh,logout}`,
`/auth/me`, `/admin/admins` (CRUD, super-admin), `/admin/audit-logs` (super-admin).

## Catalog & config (Milestone 3)

Admin-managed reference data that pricing (M4) and compatibility (M5) build on:

- **Service categories**, **vehicle types**, **materials**, **KYC document types**,
  **service cities**, **company settings**.
- Vehicle types carry the compatibility attributes the earlier build omitted —
  `has_crane`, `is_enclosed`, `is_flatbed`, `max_length_ft/width/height` — all settable via
  the admin API on create *and* update.
- Materials carry handling flags (`needs_weatherproofing`, `needs_crane_load`, `oversized`,
  `fragile`, `is_non_trading`, `requires_mining_permit`).
- KYC document types carry `requires_expiry` + `suspend_on_expiry`; the M13 expiry job is
  driven off that flag, so Insurance / PUC / Fitness Certificate / Goods Carriage Permit all
  auto-suspend.

Public reads (no auth): `GET /catalog/{categories,vehicle-types,materials,cities}` and
`GET /catalog/materials/:id/compatible-vehicles` (computes the §4.2 compatible set,
smallest-capacity first). Admin CRUD under `/admin/{categories,vehicle-types,materials,
kyc-document-types,service-cities,company-settings}` — reads open to any admin, **writes
Super Admin only** (Ops/Support is read-only on catalog), every write audited, deactivate
instead of delete.

The seed migration loads the five §2 categories, the §4.2 vehicle fleet (indicative
capacities — confirm exact tonnage per model before launch), the §5 KYC document set, and a
starter set of materials. No pricing is seeded (that is M4, and starts at 0).

### Cold-start runbook

A fresh database needs migrations applied before it can serve. After `docker-compose up`,
run `npm run migration:run` — this creates all schema, seeds the bootstrap Super Admin
(M2), and seeds the catalog (M3). The platform still cannot **quote** until a Super Admin
publishes a pricing version in Milestone 4 (`RATES_NOT_CONFIGURED` guards quoting by
design).

## Pricing & fare engine (Milestone 4)

Pricing lives in immutable versions: a Super Admin creates a draft (every value defaults to
0), upserts per-vehicle rate cards, then publishes - publishing freezes the version and
archives the previously-published one. Quoting resolves rates only from the published
version; a missing version or missing per-vehicle rate fails closed with
`RATES_NOT_CONFIGURED`. Ops/Finance cannot change pricing or commission (Super Admin writes
only) - enforced at the API and covered by tests.

The fare engine implements the full section-4.1 stack with an itemized breakdown: base +
slab distance (over billable km, after included km) + weight surcharge per tonne above a
free baseline (the audit-M2 fix - actually applied) + labour + waiting beyond the free
window + additional stops + night % - lifted to the minimum-fare floor, minus coupon
(flat/percent with cap), = service subtotal; + toll/parking/permit pass-through at zero
margin + GST (on the discounted service only) = customer payable. Commission applies to the
service subtotal only - never pass-through, never GST, and per section 4.5's literal
enumeration it excludes the additional-stop charge. Category percentages are seeded from the
spec (Home 10, Construction 8, Machine 12, Centering 10; Non-Trading 0 until an admin sets
it) in a configurable commission_rules table.

Formula-structure choices the spec leaves open (documented in the engine source; all
rates/percentages come from config, nothing invented): night surcharge = pct x (base +
distance); GST excludes pass-through; commission is computed on the pre-coupon section-4.5
component sum.

Endpoints: POST /quotes/preview (public itemized quote, commission stripped - the value M5
bookings snapshot via the returned pricingVersionId); /admin/pricing/versions (list, get,
create-draft, upsert-rates, publish); POST /admin/pricing/simulate (admin simulator,
commission included); /admin/commission-rules; /admin/coupons.


## Compatibility & booking creation (Milestone 5)

Customers create bookings through a two-step flow. `POST /bookings/quote` validates the
chosen vehicle against the material and the declared weight, prices the trip via the M4
engine, and persists a short-lived quote (15-min TTL). `POST /bookings` confirms a quote
into a booking, freezing the full fare snapshot + pricing_version_id so later pricing edits
never rewrite historical fares. Confirmation is idempotent (@Idempotent) and re-checks the
active pricing version, so a stale quote fails with QUOTE_EXPIRED.

The booking-time hard block is the downstream closure of audit H1: an overweight choice
(declared weight > vehicle capacity) is rejected with VEHICLE_OVERWEIGHT, and an
incompatible choice with VEHICLE_INCOMPATIBLE plus the failed rule (REQUIRES_CRANE /
REQUIRES_ENCLOSED / REQUIRES_FLATBED_OR_LONG / NOT_IN_ALLOWLIST). Both responses include the
smallest vehicle that would actually work, for a one-tap fix. Pickup/drop capture
state/city/pincode on both ends (pickup_state/drop_state promoted to columns for M10's
interstate e-way logic) and declared goods value is captured at the source (audit H2).

Distance and reverse-geocoding sit behind DistanceService / GeocodingService seams — dev/
test stubs trust client input so the flow is hermetic; the Google Maps impls (Master Spec
section 8) drop in behind the same interfaces later. Reads are scoped to the authenticated
customer: a customer can never read another customer's booking (BOOKING_NOT_FOUND).

Endpoints: POST /bookings/quote, POST /bookings (confirm), GET /bookings,
GET /bookings/:id — app audience, customer role.

## Booking state machine + audit (Milestone 6)

Bookings move through an explicit, pure state machine — created to assigned to dispatched to
in_transit to delivered to settled, with cancellation allowed only before in_transit. Any
illegal move is rejected with BOOKING_INVALID_TRANSITION; the transition graph is unit-tested
in isolation. Every transition runs in a row-locked transaction that updates the booking,
appends an immutable booking_status_history row (from, to, actor, reason, metadata), and
emits a domain event on the EventEmitter2 bus — so dispatch (M7) and settlement (M8) react to
state changes rather than being wired in directly. Admin-initiated transitions also land in
the global audit log. Customer endpoints: POST /bookings/:id/cancel (pre-transit) and
GET /bookings/:id/history.

## Realtime & dispatch (Milestone 7)

When a booking is created for immediate service, a domain event kicks off dispatch. The
engine finds the nearest AVAILABLE driver operating the right vehicle type within a radius
using PostGIS (ST_DWithin for the index-friendly filter, ST_Distance for ordering — backed by
a GiST index on driver_profiles.last_location), makes a single offer with an acceptance
window, and — this is the audit-H4 fix — schedules the window as a BullMQ delayed job rather
than sleeping inside the request. If the window elapses unanswered, the job expires the offer
and re-offers to the next-nearest driver; a reject re-offers immediately; dispatch stops after
a configurable number of attempts.

Accepting is atomic: the booking row is locked and only the first driver wins (later accepts
get BOOKING_ALREADY_ASSIGNED), sibling offers are cancelled, the booking transitions to
assigned through the M6 state machine, and the driver is marked on-trip. A Socket.IO gateway
(authenticated with the same app JWT in the handshake) pushes offers to drivers
(`driver:{userId}` rooms) and status to customers (`customer:{customerId}` rooms); accept and
reject go through REST for a clean, idempotent, testable write path.

Driver endpoints (app audience, driver role): POST /drivers/me (profile), PATCH
/drivers/me/availability (go online/offline), POST /drivers/me/location (PostGIS point),
GET /drivers/me/offers, POST /drivers/offers/:id/accept, POST /drivers/offers/:id/reject.

Dispatch radius, acceptance-window seconds, and max attempts are env-configurable operational
tunables (DISPATCH_RADIUS_KM=15, DISPATCH_ACCEPTANCE_WINDOW_SECONDS=30, DISPATCH_MAX_ATTEMPTS=8
by default) — not spec pricing/compliance numbers. BullMQ shares the app's Redis connection.

## Wallet, settlement & TDS (Milestone 8)

When a driver marks a booking delivered, a domain event auto-settles it. Settlement reads the
FROZEN fare snapshot on the booking — it never re-prices — and computes the driver's earning
in integer paise (no floating point): service earning + toll/parking/permit reimbursement −
platform commission − TDS. GST never touches the driver (it is tax collected for remittance).
Every settlement is idempotent per booking (unique booking_id) and writes balanced,
append-only ledger entries under a wallet row lock, so the wallet balance is always the exact
sum of its ledger.

The settlement formula lives in one pure, unit-tested function (SettlementCalculator). Its
composition choices — driver earns the pre-coupon service subtotal (platform absorbs the
coupon), pass-through is reimbursed, GST excluded, TDS applied on the net-before-TDS base —
are documented in the source and should be confirmed against Master Spec §6/§7; they are
isolated so a different payout model is a one-function change.

The TDS rate is a configurable field in company settings (tds_rate_pct), defaulting to 0
(disabled) — the platform never assumes a statutory rate. Set it to your confirmed rate and
every subsequent settlement withholds accordingly.

Driver trip-progress endpoints advance an assigned booking through the M6 state machine
(assigned → dispatched → in_transit → delivered), each scoped to the assigned driver.
Payouts debit the wallet and record the intent (actual bank/UPI disbursement is a later
gateway integration); a payout that would overdraw the wallet is rejected.

Endpoints — driver: POST /drivers/me/bookings/:id/{dispatch,pickup,deliver},
GET /drivers/me/bookings, GET /drivers/me/wallet, GET /drivers/me/wallet/ledger. Admin:
GET /admin/settlements, GET /admin/drivers/:id/wallet[/ledger], POST /admin/bookings/:id/settle
(recovery), GET /admin/drivers/:id/payouts, POST /admin/drivers/:id/payout (Finance/Super
Admin only, audited).

## Verification, cancellation & claims (Milestone 9)

**Trip verification (OTP).** On assignment the backend generates a drop OTP (always) and a
pickup OTP (when configured). These are shared secrets between customer and driver — held
server-side, readable only by the owning customer (GET /bookings/:id/otp), and the DRIVER's
verification attempts are rate-limited with lockout after N tries. Delivery is blocked
(DROP_OTP_INVALID) until the driver enters the code the customer gives them; pickup can be
gated the same way (pickup_otp_required). This is the Porter/Uber proof-of-delivery model and
closes the audit's DROP_OTP gap.

**Cancellation policy.** Cancellation is free before assignment or within a configurable grace
window, then charges a stage-based fee (flat + % of the service subtotal) once a driver is
committed — the Uber/Porter model. GET /bookings/:id/cancellation-quote previews the fee
before the customer commits. When a fee applies, it is credited to the committed driver's
wallet through the ledger (cancellation_fee entry) via a domain event, so booking code never
depends on wallet code. All fee amounts are configurable and default to 0 — no fee number is
invented.

**Claims.** A customer files a damage/loss/shortage claim against an in-transit or delivered
booking; the claimed amount is capped at the declared goods value captured at booking (audit
H2). Full lifecycle: filed → under_review → approved/rejected → resolved, admin-reviewed and
audited. An approved claim can be charged to the driver's wallet (driver-at-fault) as a
ledger entry, allowed to go negative — a genuine liability recovered from future earnings.

Endpoints — driver: pickup/deliver now take an { otp }. Customer: GET /bookings/:id/otp,
GET /bookings/:id/cancellation-quote, POST /claims, GET /claims. Admin: GET /admin/claims,
POST /admin/claims/:id/review, POST /admin/claims/:id/resolve, plus OTP/cancellation config
on company settings.

## Compliance — e-way, permit, GST invoicing (Milestone 10)

**E-way bill (audit H2).** Whether an e-way bill is required is assessed against the DECLARED
GOODS VALUE — never the fare — and whether the movement crosses state lines (pickup vs drop
state). A bill is required when goods value ≥ a configurable threshold (default ₹50,000, the
standard GST figure). Dispatch is blocked (EWAY_BILL_REQUIRED) until a number is recorded; the
customer can supply a consignor-provided number, and platform generation via NIC/GSP is an
integration seam. Validity is set from the trip distance (a day per configurable km).

**Mining/transit permit.** Materials flagged requires_mining_permit (sand, minor minerals)
cannot be dispatched until a permit number is recorded (MINING_PERMIT_REQUIRED) — the legal
transit-pass requirement, enforced before goods move.

**Non-trading materials** move under the consignor's own e-way bill and carry zero platform
commission (from M4); the invoice covers the transport service only.

**GST invoicing (§7.2).** On delivery, a tax invoice is issued from the company's GSTIN/legal
fields with a gapless per-financial-year number (locked counter): IGST for interstate
movement, CGST + SGST for intra-state, split so the halves reconcile exactly to the GST amount.
Taxable value + GST come from the frozen fare snapshot — never re-rated. Idempotent per booking.

Endpoints — customer: GET /bookings/:id/compliance, POST /bookings/:id/permit,
POST /bookings/:id/eway, GET /bookings/:id/invoice. Admin: GET /admin/invoices,
GET /admin/bookings/:id/eway, POST /admin/bookings/:id/invoice (recover). Config on company
settings: company_state_code, eway_threshold, eway_validity_km_per_day.

## Quotation, ratings, fleet & notifications (Milestone 11)

**Quotation flow (§4.1a).** Categories priced by quotation (e.g. Machine Shifting) can't be
instant-quoted; the customer files a request, Ops prices it (with a validity window), and the
customer accepts — which converts it into a booking with a frozen breakdown (quoted amount as
the service subtotal, category commission applied), so dispatch, settlement, and invoicing all
work unchanged. This is the Porter on-demand-quote model for large/complex moves.

**Ratings.** After delivery both sides rate 1–5 with an optional comment (one per side per
booking). The driver's aggregate (avg + count) is denormalised onto the profile, recomputed
exactly under a row lock rather than incrementally, so it never drifts.

**Fleet.** Drivers register and manage their own vehicles (registration number, make/model,
active flag), scoped to the driver.

**Notifications.** Device tokens register per user (FCM/APNs); a NotificationService fans out
to a driver's/customer's active devices through a push seam (logs in dev, real SDK is a
one-file swap). A listener pushes the customer updates on assignment, dispatch, transit,
delivery, and cancellation.

Endpoints — customer: POST/GET /quotations, /quotations/:id/accept|reject,
POST /bookings/:id/rate-driver, POST /devices. Driver: /drivers/me/vehicles CRUD,
POST /drivers/me/bookings/:id/rate-customer. Admin: GET /admin/quotations,
POST /admin/quotations/:id/quote.

## Admin support & analytics (Milestone 12)

**Support ticketing.** Customers and drivers open tickets (optionally linked to a booking),
with a threaded message conversation. Ops lists/filters by status, assigns, replies, and moves
tickets through open → in_progress → waiting → resolved → closed. A requester reply on a
resolved/waiting ticket reopens it; a closed ticket takes no new messages. Ownership is
enforced — a requester only sees their own tickets.

**Operational analytics** (admin, read-only aggregates over existing tables):
- Overview — booking funnel by status with cancellation + fulfilment rates; GMV, commission,
  TDS, net settled to drivers; driver counts + verified + average rating; claims by status.
- Bookings trend — daily counts over the last N days.
- Top drivers — leaderboard by net earnings.

The rate derivations are isolated in a pure, unit-tested helper (no divide-by-zero, exact
percentages). All money aggregates read the settlement ledger in paise and render rupees.

Endpoints — app: POST/GET /support/tickets, GET /support/tickets/:id,
POST /support/tickets/:id/messages. Admin: GET /admin/support/tickets[/:id],
POST /admin/support/tickets/:id/messages, PATCH /admin/support/tickets/:id;
GET /admin/analytics/overview, /bookings-trend, /top-drivers.

## KYC verification, expiry jobs & contract freeze (Milestone 13)

**Driver KYC verification.** Drivers submit documents of the types defined in the KYC catalog;
admins verify or reject them. A driver's `is_verified` is never a manual toggle — it is
recomputed from their held documents against the MANDATORY active types: verified iff every
mandatory type has an approved, non-expired document. Dispatch has been secure-by-default since
M7 (`is_verified = true AND is_suspended = false` in the nearest-driver query), so an unverified
or suspended driver simply receives no offers.

**Expiry-driven suspension (audit H3).** A nightly cron (also triggerable by an admin) runs an
expiry sweep: for every verified document whose expiry has lapsed and whose type carries
`suspend_on_expiry`, it marks the document expired, drops the driver's verification, suspends
them, and takes them offline. This is driven entirely off the `suspend_on_expiry` flag in the
document catalog — never a hardcoded document set — which is exactly the H3 finding.

The verification and expiry rules live in a pure, exhaustively unit-tested helper.

Endpoints — driver: GET/POST /drivers/me/kyc/documents. Admin: GET /admin/kyc/documents/pending,
GET /admin/kyc/drivers/:id/documents, POST /admin/kyc/documents/:id/review,
POST /admin/kyc/run-expiry-sweep.

## Contract freeze

- **Local dev compose** — the `api` service sits behind the `full` profile, so
  `docker compose up -d` starts only postgres + redis (run the API on the host with
  `npm run start:dev`); `docker compose --profile full up -d` runs the whole stack containerised.
- **Dependency sweep** — a non-breaking `npm audit fix` was applied. Remaining advisories are in
  dev-only transitive tooling and require breaking major upgrades; they are intentionally
  deferred rather than forced at freeze.
- **Carried-forward flags to confirm before production** — the driver settlement formula
  (`SettlementCalculator`, M8) should be confirmed against Master Spec §6/§7; real bank/UPI
  payout disbursement, Google Maps distance/geocoding, FCM/APNs push, and NIC/GSP e-way
  generation are all isolated seams to wire to their providers.

## Starter data seed

`npm run seed:starter` (with the server running) loads a market-benchmarked starter setup via
the API: a published rate card for all 10 vehicle types, commission rules per category, and
company settings (GST identity + a sensible cancellation policy). TDS is left at 0 — set your
confirmed rate. This gets you real quotes in one command; adjust every number for your business.

## Increment A (in progress) — Admin bookings read

Read-only ops projection over existing booking data (no new business logic):
- `GET /admin/bookings` — paged, filterable queue (status, city, driverId, customerId, from/to,
  q=booking-code; limit/offset mirroring the audit-log pattern). Returns summaries with customer
  phone, driver name, total, and payment status.
- `GET /admin/bookings/:id` — full detail: core fields, frozen fare breakdown, the immutable
  state timeline, and payment status.

Write actions (state-changing, audited, idempotent; each returns the same detail projection):
- `POST /admin/bookings/:bookingId/assign` — force-assign a driver (Ops/Super Admin). Hard checks
  (verification, vehicle compatibility) never overridable; soft check (offline driver) overridable
  with `force`.
- `POST /admin/bookings/:bookingId/cancel` — cancel with reason (Ops/Super Admin); fee ladder with
  `waiveFee`/`cancellationFee` override; `refund: none|auto|full`. Admins may cancel through
  `in_transit` (operational exception; customers still cannot).
- `POST /admin/bookings/:bookingId/refund` — standalone refund (Finance/Super Admin); `source`
  (gateway) or `wallet`; capped at remaining captured amount.

## Production increment 2 — Server-side distance (pricing integrity)

Trip distance is now resolved SERVER-SIDE and the client-declared distance is only a hint. The
authoritative figure is either the Google Distance Matrix result (when `GOOGLE_MAPS_API_KEY` is
set) or a road-factored great-circle (haversine) estimate computed from the actual pickup/drop
coordinates — so a customer cannot understate distance to underpay. A Google outage falls back
to the estimate (a maps failure never blocks a booking), and results are cached in Redis keyed
by ~100m-rounded coordinates to control API cost. The geo maths live in a pure, unit-tested
helper; the Google call is the single seam to wire.

## Production increment 1 — Payments & hardening

**Payments.** The backend now captures real money. A `payment_orders` record tracks payment per
booking (amounts in paise); the gateway (Razorpay-shaped) is a seam — order creation, refunds,
and payouts stub safely in test mode and are a single-file swap for the live SDK. Webhook
SIGNATURE VERIFICATION is implemented for real (HMAC-SHA256 over the raw body, constant-time,
fails closed in live mode without a secret) because it is the security boundary for
money-moving callbacks. Capture is idempotent; a cancelled PAID booking is auto-refunded via a
domain-event listener. Prepayment gating is configurable (`PAYMENTS_REQUIRE_PREPAYMENT`,
default off — B2B logistics is frequently postpaid).

Endpoints — customer: POST /bookings/:id/payment/order, GET /bookings/:id/payment. Webhook:
POST /payments/webhook (public, HMAC-verified).

**Production preflight.** The app refuses to boot in an unsafe production configuration
(NODE_ENV=production): the dev identity stub must be off, JWT secrets must be strong non-
placeholders, CORS must not be a wildcard, the bootstrap admin password must be rotated, and
live payments must have a webhook secret. Fail-fast beats a silent insecure launch.

**Nightly wallet reconciliation.** A cron asserts every wallet balance equals the sum of its
ledger entries and logs an error (page-worthy) on any drift. Also runnable on demand at
GET /admin/reconciliation. A financial ledger you don't reconcile is a bug waiting to be found
by a customer.

**Local-dev compose fix.** The `api` service is behind the `full` profile, so
`docker compose up -d` starts only postgres + redis — run the API on the host. This removes the
port-3000 clash between the container and `npm run start:dev`.

### Milestone 1 demo endpoints
`src/system/system.controller.ts` contains throwaway endpoints used to exercise the M1
plumbing end-to-end (and in the e2e suite). They are **not** domain endpoints and will be
removed once real state-changing endpoints exist:

- `GET  /api/v1/system/request-id` — echoes the request id.
- `POST /api/v1/system/echo` — `@Idempotent()`; returns a fresh token, replayed on retry.
- `GET  /api/v1/system/boom` — raises a domain error to show the envelope.
