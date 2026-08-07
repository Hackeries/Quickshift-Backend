# QuickShift — Conformance & Bug Audit

**Codebase:** `QuickShift-main.zip` · **Reference:** `QuickShift-Master-Specification.md`
**Reviewed:** backend (FastAPI + MongoDB, ~8,700 LOC, 18 routers / 20 services) against every spec section. Frontend (React/TS, 26 pages) reviewed structurally only.
**Method:** static reading of the actual source. The test suite (`test_core.py`, `backend_test.py`) hits a live API + MongoDB + Emergent object storage and could not be executed in this environment, so this audit is source-based, not run-based. Every finding cites file and line.

---

## Verdict

This is a serious, well-architected implementation — not a "Porter clone tutorial." The state machine, pricing engine, RBAC, TDS ledger, quote snapshotting, and audit trail are built the way the spec asks. The problems are concentrated in a handful of places where a rule was *scaffolded but wired to the wrong input*, and they matter because they sit exactly on the spec's own "this is where errors hide" list (§4.2 compatibility, §4.4 dispatch, §5 expiry, §7.3 e-way).

Two things to know before the details:

- The bundled `.emergent/summary.txt` is **stale** — it claims "no Phase 2 code has been written yet," but the fare engine, compatibility matrix, full state machine, settlement/TDS, e-way, and expiry jobs are all present. Don't use that file as a status source.
- The build **diverges from the "locked" stack in §8**: the spec locks Flutter + Node/NestJS + PostgreSQL/PostGIS; the code is FastAPI + MongoDB + React, with geospatial done as in-application Haversine rather than PostGIS. Foundational, but apparently agreed mid-build.

---

## Findings at a glance

| # | Severity | Spec | Finding |
|---|----------|------|---------|
| H1 | High | §4.2 | 3 of 4 compatibility dimensions can never be satisfied — vehicle flags they read (`has_crane`, `is_enclosed`, `is_flatbed`/`max_length_ft`) can't be set anywhere |
| H2 | High | §7.3 | E-way bill threshold is tested against the **freight fare**, not the declared **goods value** — so it will almost never fire when legally required |
| H3 | High | §5 | Expiry auto-suspend silently skips Fitness Certificate and permits (hardcoded doc-type set diverges from the catalog keys) |
| H4 | High | §4.4 | The 20–30s driver acceptance window is collapsed to a 3-second sleep — most bookings will fall through to `NO_DRIVER_FOUND` |
| M1 | Medium | §4.6 | Customer cancellation fee is computed and displayed but never actually collected |
| M2 | Medium | §4.1 | The "weight/load surcharge within capacity" fare component is not implemented (the pricing knob is dead) |
| M3 | Medium | §2/§7.3 | Non-trading (internal transfer) e-way classification is a literal no-op (`pass`) |
| M4 | Medium | §4.6 | No driver-strike / no-show SLA automation |
| M5 | Medium | §3 | Fleet account is partial — the "assign to sub-drivers + per-driver earnings/payout" dashboard isn't there |
| L1 | Low | §8 | Stack diverges from the locked stack; no PostGIS |
| L2 | Low | §4.4/§7.3 | Interstate logic depends on a `state` field that may not be populated on bookings |
| L3 | Low | §5 | Expiry scan filter uses a status value (`pending_upload`) that isn't the enum's (`pending`) |
| L4 | Low | §4.2 | Only 4 vehicle types seeded; no crane/hydra, so crane-load categories have no compatible vehicle out of the box |
| L5 | Low | — | Out of the box the app can't take a booking until an admin publishes pricing *and* creates materials (by design, but worth an onboarding note) |

---

## High-severity findings

### H1 — The compatibility matrix hard-blocks on vehicle attributes that can never be set (§4.2)

`services/materials.py` enforces the §4.2 handling flags exactly as written — as hard blocks, not warnings:

- L196: `needs_crane_load` requires `vt.get("has_crane")`
- L202: `needs_weatherproofing` requires `vt.get("is_enclosed")`
- L208: `oversized` requires `vt.get("is_flatbed")` or `vt.get("max_length_ft") >= 22`

But nothing can ever set those fields to true:

- The admin schema `VehicleTypeIn` / `VehicleTypeUpdateIn` (`routers/admin_config.py`, ~L30–66) exposes only `name, code, body_type, capacity_kg, length_ft, description, sort_order, is_active`. There is no `has_crane`, `is_enclosed`, `is_flatbed`, or `max_length_ft`.
- `SEED_VEHICLE_TYPES` (`domain/catalog.py`) sets `length_ft` — **not** `max_length_ft` — and none of the boolean flags.

**Consequence:** any material an admin flags `needs_crane_load`, `needs_weatherproofing`, or `oversized` becomes **un-bookable on every vehicle**. This bites the flagship case directly: §2 says cement carries a weatherproofing flag; a cement material flagged per spec cannot be booked at all. The oversized branch also has a field-name bug — it reads `max_length_ft` while the rest of the system stores `length_ft`, so the length fallback is always `0`.

The system fails *closed* (it over-blocks rather than mis-allows), so it's a functional break, not a safety hole — but it neutralizes three-quarters of the matrix the spec treats as core.

**Fix:** add `has_crane`, `is_enclosed`, `is_flatbed` (bool) and either rename the read to `length_ft` or add a `max_length_ft` field, to both the vehicle-type schema (create + update) and the seed; backfill existing vehicle types.

### H2 — E-way bill threshold is compared against the freight fare, not the goods value (§7.3)

`services/eway.py` L55: `consignment_value = float(booking.get("total") or 0)`, and the threshold check at L69 compares that to ₹50k/₹1L/₹2L.

But `booking.total` is the **transport fare** (base + distance + labour + GST + pass-through), while the §7.3 threshold is defined on the **declared value of the goods being moved**. The booking flow never captures a declared goods value — the router only calls `compute_quote` (`routers/booking.py` L102), and the quote inputs (`services/fare.py` L200) carry weight/labour/etc. but no goods value.

**Consequence:** a ₹4,000 cement-delivery fare never crosses ₹50,000 even when the cement is worth ₹2 lakh, so the e-way intent almost never generates when it's legally required — while the surrounding mechanics (state-wise table, ODC validity, Part B skip) are all correct and would work fine if fed the right number. This is the one place where a compliance miss is a *legal* error, not just an app error, which is precisely what §7 warns about.

**Fix:** capture `declared_goods_value_inr` at booking (and quotation) time and pass it as the consignment value to `eway.compute_intent`.

### H3 — Expiry auto-suspend skips Fitness Certificate and permits (§5)

`services/expiry.py` L27:

```python
MANDATORY_DOC_TYPES = {"aadhaar", "pan", "driving_licence", "vehicle_rc", "insurance", "puc", "fitness"}
```

and L101 suspends only when `doc_type in MANDATORY_DOC_TYPES`.

The catalog's actual doc-type keys (`domain/catalog.py`) are `driving_licence`, `pan_card`, `vehicle_rc`, `insurance`, `puc`, `fitness_certificate`, `goods_carriage_permit`. So:

- `fitness_certificate` never matches `"fitness"` → **FC lapse does not suspend**, despite §5 saying to "treat it exactly like insurance."
- `goods_carriage_permit` isn't in the set → **permit lapse does not suspend**, despite the catalog marking it `suspend_on_expiry: True`.
- `pan_card` ≠ `"pan"`, and `"aadhaar"` isn't even a catalog document.

The catalog *already* declares `suspend_on_expiry: True` on insurance / puc / fitness_certificate / goods_carriage_permit — expiry.py just ignores that flag in favor of a divergent hardcoded set.

**Fix:** drive suspension off the catalog's `suspend_on_expiry` flag rather than the hardcoded set; that single change fixes FC, permit, and any future doc.

### H4 — Dispatch acceptance window is collapsed to a 3-second sleep (§4.4)

`services/dispatch.py` L190: `await asyncio.sleep(min(cfg["accept_window_s"], 3))` between radius rounds. The configured window (§4.4 step 3: "fixed acceptance window, e.g. 20–30 sec") is capped at 3 seconds, and the whole radius-expansion loop runs *synchronously inside the confirm request*.

**Consequence:** real drivers can't accept inside 3 seconds, so every round expires almost immediately, the radius walks to its cap in ~15s, and the booking lands on `NO_DRIVER_FOUND` unless a driver's `accept_broadcast` happens to fire in that tiny window. It also blocks the customer's HTTP request for the duration. The code comment concedes this ("short sleep in MVP; real system uses events"), and the pieces for the right design are already there (`dispatch_broadcasts` rows with `expires_at`, plus `accept_broadcast`).

**Fix:** make dispatch fire-and-return after broadcasting a round, and resolve round expiry via a background timer/job (BullMQ-style, as §8 recommends) rather than an inline sleep. §4.4 step 5's "notify the customer immediately on `NO_DRIVER_FOUND`" is already correctly wired.

---

## Medium-severity findings

### M1 — Customer cancellation fee is computed but never collected (§4.6)

`services/booking.py` (transition, ~L305–332) computes the ladder `fee` and writes `cancellation.fee_inr` for every cancel type, but only calls `wallet.charge_cancellation_fee` when `to_state == "CANCELLED_BY_DRIVER"`. For `CANCELLED_BY_CUSTOMER`, `wallet.charge_cancellation_fee` (`services/wallet.py`) explicitly no-ops and returns `None`. Under the Option-B money flow (customer pays the driver directly), there's no rail to collect a pre-payment customer fee, so the §4.6 customer ladder is cosmetic today. **Fix:** capture a payment authorization / hold at confirm time so the fee is actually enforceable, or make the model explicit that customer fees are advisory until Option-A split settlement lands.

### M2 — Weight/load surcharge within capacity is not implemented (§4.1)

`pricing.default_vehicle_rate()` defines `weight_surcharge_per_tonne`, but `fare.compute_quote` never reads it. §4.1 lists "Weight/Load Surcharge (if declared weight exceeds a free baseline within capacity)" as a fare line. Overweight is correctly a hard block (good), but the within-capacity surcharge is missing — the knob is dead. **Fix:** implement the surcharge against a free-baseline field, or remove the knob so pricing config doesn't imply a feature that doesn't exist.

### M3 — Non-trading material e-way classification is a no-op (§2 / §7.3)

`services/eway.py` L56–58:

```python
if booking.get("is_non_trading_material"):
    pass
```

§2 requires internal transfers be flagged distinctly "so it isn't wrongly treated as a taxable transaction for e-way bill purposes." Right now it's treated identically to a taxable sale. **Fix:** set the supply/transaction sub-type (e.g. "job work / branch transfer") and adjust the document-type classification instead of `pass`.

### M4 — No driver-strike / no-show SLA automation (§4.6)

§4.6: "Driver no-show beyond SLA → automatic full refund + driver strike." No strike counter or SLA-based auto-refund exists; driver cancellation charges a wallet fee but accrues nothing. **Fix:** add a strike ledger on the driver profile and an SLA timer that auto-refunds + strikes on no-show.

### M5 — Fleet account is partial vs §3

The two account types the spec insists on *do* exist: `account_type` is `owner_driver` / `fleet` (`routers/driver.py` L168+), fleet requires business PAN + GST (catalog), and owner-driver is capped at one vehicle. What's missing is the §3 fleet **mini-dashboard**: dispatch assigns to the fleet account's `user_id` and the wallet/payout is per fleet account — there's no assignment of bookings to individual hired drivers, no per-driver earnings split, no per-driver payout routing. Roadmap §11 defers "multi-vehicle assignment" (Phase 2) and "fleet management tools" (Phase 3), so this is roadmap-consistent, but flagging that the §3 aspiration isn't met yet.

---

## Low-severity / notes

- **L1 — Stack divergence (§8):** FastAPI + MongoDB + React vs the locked Flutter + Node/NestJS + PostgreSQL/PostGIS. Nearest-driver search is in-app Haversine (`dispatch._haversine_km`); PostGIS/`$geoNear` is noted as future. Fine at current scale; revisit before driver counts grow, per §8's own argument.
- **L2 — Interstate depends on a `state` field:** both the interstate permit gate (`dispatch._eligible_drivers`, L112–123) and the interstate e-way threshold (`eway.compute_intent`) read `pickup.state` / `drop.state`. If bookings store only coordinates and never populate `state`, both silently fall back to intra-state. Verify `state` is captured (reverse-geocoded) at booking time.
- **L3 — Expiry scan status filter:** `run_scan` excludes `status: pending_upload`, but `DocStatus` uses `pending`. Harmless today, but the intended exclusion may not match.
- **L4 — Seeded fleet is thin:** only `tata_ace`, `pickup`, `eicher_14ft`, `tipper`. The §4.2 matrix envisions two-wheeler through crane/hydra/trailer. Launch is Construction-Material-only so this is acceptable, but there's no crane/hydra, so crane-load or machine-shifting materials have no compatible seeded vehicle even after H1 is fixed.
- **L5 — Cold-start onboarding:** no materials are seeded and no pricing is published at bootstrap (both correct-by-design — pricing must be explicitly published, materials explicitly created). Net effect: the app can't accept a booking until an admin (a) publishes a pricing version and (b) creates materials with `allowed_vehicle_type_codes` + flags. Worth a one-line runbook note so it isn't mistaken for a bug.

---

## What's implemented well (conformant)

Called out so a fix pass doesn't disturb the parts that are right:

- **State machine + immutable audit (§4.3):** strict `ALLOWED_TRANSITIONS`, terminal-state set, and an append-only `booking_transitions` row per transition with actor + timestamp + geo. This is the table §4.3 says is usually missing; here it's built in.
- **Pricing (§4.5 / admin):** every knob defaults to 0, a hard `RATES_NOT_CONFIGURED` guard blocks quoting until a Super Admin publishes, published versions are immutable and **snapshotted onto each quote**, so later edits never rewrite historical fares.
- **Commission base (§4.5):** applied to the service subtotal only — correctly **excludes** toll/parking/permit pass-through and GST (`fare.compute_quote`).
- **Overweight hard-block (§4.2):** declared weight > capacity raises `VEHICLE_OVERWEIGHT` and suggests the smallest compatible vehicle — the one matrix dimension that fully works.
- **TDS (§4.5 / §7.6):** 0.1% on gross payout once cumulative FY payout ≥ ₹5L, Indian financial year (Apr–Mar), with a dedicated `tds_ledger` for finance; idempotent settlement.
- **RBAC (§3):** Super / Ops / Finance split enforced via a `RequireRoles` guard; pricing draft/publish, vehicle-type CRUD, and company config are Super-Admin-only, so Ops cannot change commission or pricing — exactly the §3 boundary.
- **E-way mechanics (§7.3):** state-wise intra-state threshold table (configurable), uniform ₹50k interstate, ODC validity at 1 day / 20 km vs 1 day / 200 km standard, Part-B skip under 50 km intra-state. Correct — just fed the wrong value (H2).
- **Trip verification (§4.7 / §4.8):** mandatory loading and unloading photos, geofenced arrival checks, drop-OTP match before completion.
- **Damage claims (§4.7):** configurable claim window (48h default) + 72h resolution SLA, liability capped at fare (or configurable flat), resolved against the pickup/drop photo baseline.
- **Quotation flow (§4.1a):** request → transporter quotes with validity → admin floor/ceiling band → customer accept → booking.
- **KYC (§5):** statutory document catalog with expiry tracking and de-duplicated 30/15/7-day reminders (suspension-set bug H3 aside).
- **DLT/OTP (§7.5):** dev-mode SMS provider abstracted behind a clean interface for a DLT-registered carrier swap.
- **Platform hygiene (§10):** idempotency keys, request IDs, structured error envelopes, body-size limits, rate-limiting, periodic expiry scan on startup.

---

## Suggested fix order

1. **H3** (expiry → drive off `suspend_on_expiry`) — smallest change, closes a real compliance/safety gap (unfit/uninsured-adjacent vehicles staying dispatchable).
2. **H1** (add vehicle flags to schema + seed + backfill) — unblocks the compatibility matrix; without it, cement/oversized/crane materials are un-bookable.
3. **H2 + M3** (capture declared goods value; classify non-trading) — the two genuinely *legal* exposures in §7.
4. **H4** (event-driven dispatch) — the biggest functional risk to the "100 bookings, zero manual DB intervention" Phase-1 acceptance criterion (§11).
5. **M1, M2, M4** (cancellation collection, weight surcharge, no-show/strike) — revenue and driver-economics correctness.
6. **M5, L-series** — roadmap-aligned; schedule with Phase 2/3.

A useful guardrail for whichever of these you tackle: the spec (§10) asks for unit + integration tests on the fare engine and state machine specifically. The compatibility matrix (H1) and expiry suspension (H3) deserve the same — both are pure functions of config, so they're cheap to test and are exactly the kind of "silent logic error" §10 is worried about.
