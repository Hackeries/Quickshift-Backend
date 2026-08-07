# QuickShift — 01: BACKEND PROMPT (fresh build)
### Repo: `quickshift-backend` · NestJS + PostgreSQL/PostGIS + Redis · Build this FIRST

> Paste this as the build brief for the backend repo. Work through the **milestones in order**. Plan each milestone before coding, test it, commit, then move on. `QuickShift-Master-Specification.md` in `/docs` is the source of truth for every rule.

---

## What you are building

The complete backend for **QuickShift**, an India-first construction & heavy-material logistics marketplace (like Porter, but purpose-built for cement, steel, sand, scaffolding, machinery). This backend serves three clients: a native **Customer** app, a native **Driver** app, and a web **Admin** portal. It owns **all** business logic — the apps render results; they never compute fares or enforce rules.

## Stack (locked — do not substitute)

NestJS (modular, DI) · PostgreSQL + **PostGIS** · Redis + **BullMQ** · Socket.IO · JWT + phone OTP · Google Maps · FCM/APNs · AWS S3 (signed URLs) · Razorpay/PhonePe/Cashfree · Docker + docker-compose for local dev.

## Non-negotiables (these are how the last build failed — design them in)

- **No dummy data.** All pricing/commission defaults to **0** and must be explicitly published by a Super Admin before the platform can quote (`RATES_NOT_CONFIGURED` guard).
- **Fail closed** on money and compliance. If a rule can't be evaluated (missing config, missing goods value), block with a clear machine-readable error code. Never guess in the platform's favour.
- **Immutability:** pricing is versioned and snapshotted onto every quote/booking; booking transitions, wallet movements, settlement, and config changes are append-only ledger/audit rows.
- **Provider abstractions** from day one (Maps, SMS/OTP, Push, Payments, GSTN e-way) — swappable by env config, with safe local defaults so development never blocks on external credentials.

---

## MILESTONE 1 — Foundation
- NestJS project, `/api/v1` prefix, config module (env-driven), Swagger/OpenAPI at `/api/docs`.
- **docker-compose** for local Postgres (with PostGIS) + Redis so anyone can run it.
- Consistent **error envelope** with stable machine-readable `code`s (the apps switch on these). Global exception filter.
- Request-ID middleware, structured logging, rate limiting, body-size limits, CORS.
- TypeORM or Prisma with **migrations** (no auto-sync in prod). Base entities: UUID PKs, timestamps, soft-delete.
- **Idempotency-key** support on state-changing endpoints.
**Done when:** app boots via docker-compose, `/api/docs` renders, health check green, migrations run.

## MILESTONE 2 — Auth & RBAC (§3)
- **Phone OTP** login for app users: OTP generate/verify with hashing, TTL, resend cooldown, per-phone + per-IP brute-force lockout. SMS behind a provider abstraction (dev provider logs the OTP; DLT provider swaps in later).
- **JWT** access + refresh with **refresh rotation + reuse detection + family revocation**.
- **Admin auth:** email/password; separate audience — an app token must never authenticate an admin endpoint and vice-versa.
- **RBAC:** roles = Super Admin, Ops/Support, Finance (admins); Customer, Driver (users). Guard decorators. **Ops/Support MUST NOT change pricing or commission** — enforce server-side.
- Append-only **audit log** (actor, action, endpoint, before/after, IP, timestamp).
**Done when:** OTP login works end-to-end (dev provider), refresh rotation + reuse detection tested, RBAC boundaries tested at the API (not just hidden UI).

## MILESTONE 3 — Catalog & config (§2, §4.2, §5)
- **Service categories** (Home Shifting, Construction Material, Centering/Shuttering, Machine Shifting, Non-Trading).
- **Vehicle types** with **all** attributes settable via admin API: `capacity_kg`, `body_type`, and 🔴 `has_crane`, `is_enclosed`, `is_flatbed`, `max_length_ft`, `max_width_ft`, `max_height_ft`. *(The last build omitted these and silently made crane/weatherproofing/oversized materials un-bookable — do not repeat.)*
- **Materials** per category with unit, typical weight/volume, allowed vehicle types, and handling flags: `needs_weatherproofing`, `needs_crane_load`, `oversized`, `fragile`, `is_non_trading`.
- **KYC document catalog** (§5) with per-doc `requires_expiry` and 🔴 `suspend_on_expiry` flags: DL, RC, Insurance, PUC, **Fitness Certificate**, **Goods Carriage Permit** (state/national + covered states), PAN; fleet adds Business PAN + GST; optional ODC.
- Service cities (geofence radius), company legal settings (for invoices).
**Done when:** admin can create vehicle types with crane/enclosed/flatbed/dimension attributes and materials with flags; a material's compatible-vehicle set is computable.

## MILESTONE 4 — Pricing & fare engine (§4.1, §4.5)
- Pricing **draft → publish** with immutable versions; every value defaults to 0; `RATES_NOT_CONFIGURED` blocks quoting until published. Versions snapshot onto quotes.
- Per-vehicle rates: base, included km, per-km (slab), minimum fare, **weight surcharge per tonne** (🔴 actually applied by the engine — the last build defined it but never used it), loading/unloading per labour, free waiting minutes, waiting per minute, night surcharge %, additional stop charge, GST %.
- **Fare engine** computing the full §4.1 formula, minimum-fare floor, coupon subtraction, toll/parking/permit **pass-through (zero margin)**.
- **Commission on the service subtotal only** — excludes pass-through and GST. Per-category, configurable.
- Fare **simulator** endpoint (admin previews a sample trip).
**Done when:** unit tests cover every fare component, the minimum floor, coupons, weight surcharge, and commission-base exclusions.

## MILESTONE 5 — Compatibility & booking creation (§4.2, §6)
- **Compatibility hard-block** (not warn): allowed-vehicle list, `needs_crane_load`→`has_crane`, `needs_weatherproofing`→`is_enclosed`, `oversized`→`is_flatbed`/dimensions, and **overweight** (declared weight > capacity = RTO overloading violation). On block, **auto-suggest the smallest compatible vehicle**.
- Booking creation captures: category, material, pickup/drop (map pin + address), 🔴 **reverse-geocoded state/city/pincode on both ends** (needed for interstate e-way + permit checks), declared weight/volume, 🔴 **declared goods value (₹)** (needed for e-way), mandatory material photos, options (labour, waiting, stops, night, coupon).
- Quote snapshot persisted onto the booking.
**Done when:** overweight and incompatible bookings are blocked with the suggestion; a valid booking persists with state + goods value captured.

## MILESTONE 6 — State machine + audit (§4.3)
- Strict transition table: `DRAFT → (QUOTE_REQUESTED → QUOTE_PROVIDED →) CUSTOMER_CONFIRMED → SEARCHING_DRIVER → DRIVER_ASSIGNED → EN_ROUTE_TO_PICKUP → ARRIVED_AT_PICKUP → LOADING_VERIFIED → IN_TRANSIT → ARRIVED_AT_DROP → UNLOADING_VERIFIED → COMPLETED → SETTLED`, plus `CANCELLED_BY_CUSTOMER/DRIVER/ADMIN`, `NO_DRIVER_FOUND`, `DISPUTED`, `REFUNDED`.
- Every transition writes an **immutable, timestamped, geotagged row** (booking, from, to, actor, time, geo). Illegal transitions rejected.
**Done when:** tests assert every legal transition passes and every illegal one is rejected.

## MILESTONE 7 — Realtime + dispatch (§4.4) 🔴
- **Socket.IO** layer: drivers publish location while online/on-trip; customers subscribe to their active booking's driver location + status; admins get a live feed. Per-connection auth (drivers publish only their own location; customers subscribe only to their own bookings).
- **PostGIS** nearest-driver query (§4.4) — not application-code distance math. Load-test this; it's the highest-frequency query.
- **Event-driven dispatch:** on `CUSTOMER_CONFIRMED`, broadcast to eligible drivers (vehicle match, online, docs valid, not busy, wallet OK, permit covers route) and **return immediately** — never block the confirm request. A **BullMQ job** enforces the 20–30s acceptance window, expands radius on timeout up to the cap, and transitions to `NO_DRIVER_FOUND` with **immediate customer notification** (retry/schedule/support). Atomic **first-accept-wins**.
**Done when:** a booking dispatches, a driver accepts within the window (assigned), or the window/radius exhausts to `NO_DRIVER_FOUND`; the confirm request never hangs.

## MILESTONE 8 — Wallet, settlement, TDS (§4.5 Option B, §7.6)
- Driver **wallet** as an append-only ledger; balance derived; **min-balance guard** blocks dispatch eligibility.
- On `SETTLED`: commission auto-debit + payout credit (idempotent).
- **TDS** 0.1% on gross payout once cumulative FY (Apr–Mar) payout ≥ ₹5L; dedicated TDS ledger; deposit-by-7th reporting.
**Done when:** settlement writes correct ledger rows, TDS triggers at the threshold, and re-running settlement doesn't double-charge.

## MILESTONE 9 — Verification, cancellation, claims (§4.6, §4.7, §4.8)
- **Geofence** arrival checks for pickup + drop (default 100m); no self-report from 5km away.
- **Mandatory** timestamped/geotagged **loading + unloading photos** (S3 signed URLs).
- **Drop OTP** required before `COMPLETED`.
- **Cancellation ladder charges both sides** (🔴 the last build only charged drivers): driver fee → wallet; customer fee → collected via payment auth/hold captured at confirm. **Driver no-show → automatic full refund + driver strike** (strikes accrue; threshold suspends).
- **Damage claims:** window (24–48h configurable), 72h SLA, liability cap (fare or flat), resolved against the photo evidence.
**Done when:** completion requires geofence + photos + OTP; both cancellation sides collect; a claim can be opened and resolved within cap.

## MILESTONE 10 — Compliance scaffolding (§7)
- **E-way bill intent** on threshold crossing, evaluated against 🔴 **declared goods value** (not the fare): state-wise intra thresholds table (admin-editable) + uniform ₹50k interstate; validity 1 day/200km standard vs **1 day/20km ODC**; Part-B skip under 50km intra-state. GSTN via GSP behind a stub.
- 🔴 **Sand mining-transit permit** config table (§7.4), per state/city, validated against sand materials **in addition to** the e-way bill.
- 🔴 **Non-trading** classified as non-sale (not a `pass` no-op).
- **GST invoicing** — Principal model (§7.2): transporter→customer invoice (their GSTIN) + QuickShift→transporter commission invoice; sequential numbering; PDF. *(Confirm with a CA before finalizing.)*
**Done when:** a booking whose goods value crosses the origin-state threshold generates a correct e-way intent; a sand booking additionally flags the permit; non-trading is classified distinctly.

## MILESTONE 11 — Quotation, ratings, fleet, notifications (§4.1a, §3, §6)
- **Quotation flow** (§4.1a) for machinery/oversized: request (photos, dims, access constraints) → transporter quotes with validity → admin floor/ceiling band → customer accepts → booking.
- **Ratings** both ways after completion; denormalized driver mean feeds dispatch ranking.
- **Fleet account** APIs (§3): assign a booking to a specific hired driver, per-driver earnings + payout routing, consolidated fleet earnings.
- **Notifications:** in-app inbox (source of truth) + FCM/APNs push; document-expiry reminders at 30/15/7 days; **call masking** (Exotel/Gupshup/MSG91) so parties don't see real numbers.

## MILESTONE 12 — Admin support + analytics (§9)
- Verification queue, manual dispatch override for `NO_DRIVER_FOUND`, complaint/claims queues, refund/credit with per-agent limits, settlement batches, coupon CRUD, wallet adjustments (audited).
- **Analytics:** revenue, bookings by category/city/vehicle, driver utilization, cancellation rate, commission revenue, and **average dispatch time (`CUSTOMER_CONFIRMED`→`DRIVER_ASSIGNED`)**.

## MILESTONE 13 — Expiry jobs, tests, contract freeze
- **BullMQ scheduled job:** scan KYC docs; 30/15/7-day reminders (de-duplicated); mark expired; 🔴 **auto-suspend driven by the catalog's `suspend_on_expiry` flag** so Insurance, PUC, **FC**, and **permit** all suspend (the last build missed FC + permit).
- **Test suite in CI:** fare engine, compatibility matrix, expiry/auto-suspend, state machine, dispatch (window + concurrency + no-driver), settlement + TDS + idempotency, e-way on goods value.
- **Freeze the API contract:** finalize OpenAPI at `/api/docs`, export a **Postman collection** covering a full lifecycle, document all WebSocket events. This is what the three app repos build against.

---

## API contract requirements (the apps depend on these)

- `/api/v1`, versioned; accurate OpenAPI; documented WebSocket events.
- Stable error codes carrying actionable detail, e.g. `RATES_NOT_CONFIGURED`, `VEHICLE_OVERWEIGHT` (returns suggested vehicle), `VEHICLE_MATERIAL_INCOMPATIBLE`, `DISPATCH_EXPIRED`, `DISPATCH_ALREADY_ACCEPTED`, `DROP_OTP_INVALID`, `GEOFENCE_TOO_FAR`, `NO_DRIVER_FOUND`, `KYC_SUSPENDED`, `WALLET_BELOW_MINIMUM`, `LOADING_PHOTOS_REQUIRED`.
- Idempotency keys on confirm/accept/complete/settle/pay.
- Signed-URL media upload for KYC + evidence photos.

## Definition of Done (backend)

Full lifecycle passes with **zero manual DB intervention**: publish pricing → create vehicle types + materials → approve driver → customer books (compatible-only, goods value captured) → dispatch → accept within window → geofenced pickup → loading photos → transit → geofenced drop → unloading photos → drop OTP → complete → settle (commission + TDS correct) → rate. OpenAPI + Postman published and frozen. Test suite green in CI. README documents env vars, provider swaps, docker-compose, and how to run tests.

**Do not start any app repo until this Definition of Done passes and the API is frozen.**
