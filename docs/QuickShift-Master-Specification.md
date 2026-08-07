# QuickShift — Master Build Specification & Prompt
### Construction & Heavy-Material Logistics Marketplace

> **How to use this document:** This is written as one complete build brief. Paste it into an AI coding tool (Claude Code opus 4.8,opus 4.7,fable 5) to start scaffolding, or hand it to a dev team/agency as the product spec. It carries forward everything from your original planning conversation and adds the business logic, edge cases, and compliance decisions that separate a feature list from a system that behaves correctly under real conditions.
>
> One honest note first: no marketplace app — not Uber, not Porter, not Rapido — shipped "zero errors, 100% accuracy" on day one, and no one ever will, including apps built with AI help. What they *do* have is exactly what this document tries to give you: every rule, state, and edge case written down precisely *before* code is written, so ambiguity — the actual source of most bugs — gets removed at the design stage instead of discovered in production. That's the real, achievable version of what you're asking for.

**Assumptions made below** (correct me if wrong): India-first launch, single city to start, all currency in ₹ (INR), GST/RBI/RTO rules referenced throughout assume India.

---

## 1. Product Overview

**Name:** QuickShift
**Model:** Asset-light marketplace — like Uber or Porter. You never own trucks. You connect people who need material moved with independent drivers/transporters, and earn commission on every completed booking.
**Core niche:** Not a generic "Porter clone" — purpose-built for **construction and heavy-material logistics**: cement, steel, sand, centering/shuttering, industrial machinery. These categories need weight/dimension validation, specialized vehicles (hydra, crane, flatbed), and compliance flows (e-way bills, mining transit permits) that a general household-shifting app doesn't need. Home Shifting stays in scope as a secondary category — it's high-frequency and helps early liquidity (see §11).
**Geography:** Single city launch strongly recommended (see the discussion after this document) before any multi-city expansion.

### 1.1 Revenue Streams
- Booking commission (primary — see §4.5 for the exact logic)
- Driver/transporter subscription plans (optional premium tier — priority dispatch, lower commission)
- Featured transporter listings
- Corporate contracts (bulk/recurring B2B accounts)
- Packing & labour services (add-on per booking)
- Insurance add-ons (also functions as your damage-claim liability tool — see §4.7)

---

## 2. Service Categories & Material Taxonomy

| Category | Typical items | Special handling |
|---|---|---|
| 🏠 Home Shifting | Household items, furniture, appliances, office shifting | Optional fragile flag; packing labour add-on |
| 🏗️ Construction Material | Cement, steel, sand, bricks, tiles, pipes, hardware materials | Weatherproofing/tarpaulin flag; **sand needs a state mining-transit permit** (§7.4); bulk items priced by weight |
| 🧱 Centering/Shuttering | Centering plates, scaffolding, props (jacks), H-frames, cuplock, steel channels, wooden planks, formwork | Bulky/irregular — needs open flatbed, not enclosed van; frequently a site-to-site round trip |
| ⚙️ Machine Shifting | Industrial machines, factory equipment, generators, CNC machines, heavy equipment | Needs crane/hydra for loading; may need an ODC (over-dimensional cargo) permit; goes through the **quotation flow** (§4.1a), not instant fare |
| 📦 Non-Trading Material | Office assets, company equipment, spare parts, inspection/checking material, internal transfer | Usually an internal transfer, not a sale — flag distinctly so it isn't wrongly treated as a taxable transaction for e-way bill purposes |

---

## 3. User Roles & Permissions

### Customer
- **Individual tier:** OTP login, book vehicle, upload material photos + declared weight, live tracking, online payment, booking history, invoice.
- **Business/Corporate tier (Phase 2):** GST-registered account, credit billing (pay monthly against invoice instead of per-trip), multiple saved site addresses, multi-user access (site engineer books, accounts team pays), recurring booking templates.

### Driver / Transporter — **this needs to be two distinct account types, not one**
Your original plan treats "Driver/Transporter" as a single role, but in construction logistics these are usually different people:
- **Owner-driver:** individual, owns and drives one vehicle.
- **Fleet/Transporter account:** a small business managing multiple vehicles and hired drivers under one account — very common in trucking/construction logistics. Needs its own mini-dashboard (assign bookings to their drivers, consolidated fleet earnings), business KYC (PAN, GST optional but recommended), and its own payout routing (does the fleet owner get paid, and separately track each driver's cut, or does the driver get paid directly?).

Shared, regardless of type: document upload with expiry tracking, accept/reject bookings, in-app navigation, earnings ledger, wallet.

### Admin — split by function, even at MVP
- **Super Admin:** full access.
- **Ops/Support Agent:** booking management, dispute handling, customer support. Should **not** be able to change commission % or pricing config.
- **Finance:** commission, settlements, GST invoicing, TDS records.
This separation matters because most fraud/abuse in these platforms happens through unrestricted admin access — cheaper to code the boundary now than retrofit it later.

---

## 4. Core Business Logic
*(This is the section that actually determines whether the app is "logical" and error-free in practice — everything else is UI around this.)*

### 4.1 Fare Calculation Engine

```
Total Fare =
    Base Fare (fixed, per vehicle type)
  + Distance Fare (₹/km × distance, slab-based per vehicle type)
  + Weight/Load Surcharge (if declared weight exceeds a free baseline within capacity)
  + Loading/Unloading Labour (optional: labourers × per-labour rate — not auto-included)
  + Waiting Charges (₹/min beyond a free waiting window, e.g. 15 min)
  + Additional Stop Charge (× stops beyond 1 pickup + 1 drop)
  + Night/Off-hour Surcharge (optional, e.g. 10pm–6am)
  + Toll/Parking/Permit costs (pass-through at actuals — zero platform margin, shown as a separate line item)
  − Coupon/Discount
  = Subtotal
  + GST (if applicable — depends on the invoicing model you pick in §7.2)
  = Customer Payable
```

Apply a **minimum fare floor** per vehicle type (protects driver economics on short trips).
Route anything above a size/weight threshold — and all of Machine Shifting — to the **Quotation Flow** below instead of auto-pricing it. Trying to instant-price a 20-ton CNC machine move the same way as a sofa is where "automatic fare" logic breaks in real deployments.

#### 4.1a Quotation Flow (heavy machinery / non-standard loads)
1. Customer submits requirement: photos, weight, dimensions, pickup/drop, access constraints (e.g. "3rd floor, no lift").
2. Request broadcasts to transporters who own compatible vehicles (crane/hydra/trailer).
3. Transporter(s) submit a quote with a validity window.
4. Customer accepts one quote → becomes a confirmed booking, entering the state machine (§4.3) from `CUSTOMER_CONFIRMED` onward.
5. Admin sets a floor/ceiling band on quotes to prevent both lowballing (undercuts driver economics) and price-gouging on urgent or rare-equipment jobs.

### 4.2 Vehicle–Material Compatibility Matrix
Every vehicle profile stores max weight, body type, and max dimensions. Every material stores typical weight/volume and handling flags (`needs_weatherproofing`, `needs_crane_load`, `oversized`, `fragile`). At booking time, the system must **hard-block** — not just warn — any mismatch:

| Vehicle Type | Approx. payload* | Body type | Typical use |
|---|---|---|---|
| Two Wheeler | up to ~20 kg | Open/box | Small parts, documents |
| Tata Ace (mini) | ~0.75–1 ton | Mini truck | Small construction loads, small home shifting |
| Pickup | ~1–1.5 ton | Open flatbed | Bricks, tiles, small equipment |
| Mini Truck | ~1.5–2.5 ton | Open/closed | Cement, small-qty sand, furniture |
| 14 Ft Truck | ~4–5 ton | Open/closed | Bulk construction material, full home shifting |
| 17 Ft Truck | ~7–9 ton | Open/closed | Larger bulk loads |
| 22 Ft Truck | ~9–10 ton | Open/closed/container | Large bulk, multi-site material |
| Trailer | 15+ ton | Flatbed | Heavy machinery, bulk steel |
| Hydra | Lift-capacity based | Crane-mounted | Loading/unloading machines, centering material |
| Crane | N/A — lifting, not haulage | Mobile crane | Heavy machine placement on site |

*\*Indicative only — confirm exact tonnage per model when configuring; the point is that the system stores and enforces a number, not the specific figure here.*

Block conditions: declared weight exceeds rated capacity (this is also an **RTO overloading violation** — a real fine, not just a UX nicety); material flagged `needs_crane_load` selected against a non-crane vehicle; `oversized` material exceeding the vehicle's bed dimensions. On block, auto-suggest the smallest compatible vehicle rather than a dead-end rejection.

### 4.3 Booking State Machine

```
DRAFT → (QUOTE_REQUESTED → QUOTE_PROVIDED →) CUSTOMER_CONFIRMED → SEARCHING_DRIVER
→ DRIVER_ASSIGNED → EN_ROUTE_TO_PICKUP → ARRIVED_AT_PICKUP → LOADING_VERIFIED
→ IN_TRANSIT → ARRIVED_AT_DROP → UNLOADING_VERIFIED → COMPLETED → SETTLED

Exception branches: CANCELLED_BY_CUSTOMER · CANCELLED_BY_DRIVER · NO_DRIVER_FOUND · DISPUTED · REFUNDED
```

Every transition writes an **immutable, timestamped log row** (booking id, from-state, to-state, actor, timestamp, geolocation where relevant). This one table is what makes disputes resolvable, and it's usually the first thing missing from fast builds — much harder to retrofit after your first fraud dispute than to build in from state one.

### 4.4 Dispatch / Matching Algorithm
On `CUSTOMER_CONFIRMED`:
1. Query available drivers: vehicle type matches, online and not on another active trip, documents currently valid (§5), within radius R.
2. Broadcast to all matches in radius R simultaneously — first-accept-wins (simplest, and the standard MVP pattern).
3. Each driver gets a fixed acceptance window (e.g. 20–30 sec).
4. No acceptance → expand radius, re-broadcast, up to a max radius/time cap.
5. Still nothing → move to `NO_DRIVER_FOUND`, **notify the customer immediately** with options (retry / schedule later / admin manual outreach). Silent waiting here is the fastest way to break a "no error" promise in practice.

### 4.5 Commission & Settlement
Commission applies to (Base + Distance + Weight surcharge + Labour + Waiting + Night surcharge) — the platform's actual service component. It does **not** apply to toll/parking/permit pass-through or GST — taxing/commissioning those creates real accounting problems later.

Category-wise commission (from your original plan — keep it **configurable**, never hardcoded): Home Shifting 10% · Construction Material 8% · Machine Shifting 12% · Centering/Shuttering 10%. Store in a `commission_rules` table keyed by category (optionally + city, + date range for promos) — you will tune these constantly.

**Money flow — decide this explicitly, don't leave it implicit:**
- **Option A (compliant, recommended once you have volume):** Prepaid digital payment routed through a licensed payment aggregator's marketplace-split feature (Razorpay Route, Cashfree Easy Split, PayU, etc.). Funds sit in an RBI-regulated escrow/nodal structure and auto-split on settlement: driver payout minus your commission. This avoids you needing your own RBI Payment Aggregator authorization.
- **Option B (simpler to start):** Driver collects payment directly (UPI/cash), and separately maintains a **wallet** with the platform that must hold a minimum balance to keep accepting bookings — commission auto-deducted from the wallet. No nodal account setup needed day one, but leakage risk if drivers don't keep the wallet funded.
- Either way: deduct **TDS at 0.1%** on driver/transporter payouts once their cumulative earnings through the platform cross ₹5 lakh in a financial year (Section 194-O, recodified as Section 393(1) Sl. 8(v) under the new Income-tax Act 2025 effective 1 April 2026) — QuickShift is legally an "e-commerce operator" here. Build this as a system ledger entry per payout, not a manual finance task.

### 4.6 Cancellation, No-show & Refund Policy
- Free cancellation while `SEARCHING_DRIVER` or earlier.
- Cancellation fee (flat or %) from `DRIVER_ASSIGNED` onward, scaled by how far along.
- Driver no-show beyond SLA → automatic full refund + driver strike.
- Customer no-show beyond the free waiting window → waiting charge; beyond a second threshold, driver can cancel with fee to customer and no strike.
- All enforced by the state machine, not a support agent's judgment call each time.

### 4.7 Dispute & Damage Claims
- Mandatory timestamped, geotagged photos at `LOADING_VERIFIED` and `UNLOADING_VERIFIED` — treat as non-optional; this is your evidentiary record.
- Damage claim window (e.g. 24–48 hrs post-delivery) → reviewed against pickup/drop photos + optional insurance add-on → resolved within an SLA (e.g. 72 hrs).
- Define liability caps up front — base liability capped at the fare amount (or a fixed ₹ figure) without the insurance add-on; decide this before your first high-value machinery claim, not after.

### 4.8 Trip Verification (fraud prevention)
- Geofence-based automatic arrival detection — a driver shouldn't be able to self-report "arrived" from 5 km away.
- Drop OTP entered by the driver (or confirmed customer-side) before `COMPLETED` fires — standard fraud prevention, and it directly protects your commission since payout shouldn't release on an unverifiable delivery.

---

## 5. Driver / Vehicle Verification (KYC)

Every document needs an **expiry field and automated re-verification reminder**, not a one-time upload:
- Driving Licence (DL)
- Vehicle Registration Certificate (RC)
- Vehicle Insurance — expired insurance should **auto-suspend** the vehicle from accepting bookings, not rely on an admin catching it
- PUC (Pollution Under Control) certificate
- **Fitness Certificate (FC)** — mandatory for every transport/commercial vehicle under Section 56 of the Motor Vehicles Act, separate from RC and insurance; valid 2 years initially, then annual renewal after the vehicle turns 8 years old. Operating without a valid FC is a punishable offence, so treat it exactly like insurance — track expiry, auto-suspend on lapse.
- Goods carriage permit — State Permit for intra-state, **National Permit** for interstate (requires coverage of 4+ contiguous states or all-India; vehicle age limit 12 years, 15 years for multi-axle). Store permit type + covered states, and block a driver from being dispatched on a booking their permit doesn't cover.
- ODC (Over-Dimensional Cargo) permit for oversized machinery loads, where applicable
- PAN — mandatory for anyone likely to cross the ₹5 lakh/year TDS threshold
- Fleet/Transporter accounts: business PAN + GST registration (required if issuing GST invoices)

---

## 6. Detailed Booking Flow

1. Customer selects service category → filters which materials + vehicle types appear next.
2. Pickup + drop location (map pin + address; multi-drop is a Phase 2 extension).
3. Material details: type, declared weight/volume, photos — mandatory, doubles as fare input and pre-loading damage-evidence baseline.
4. Vehicle selection → **only compatible vehicles shown** (§4.2) — never offer a 2-wheeler for 10 bags of cement.
5. Fare estimate (instant, §4.1) or quote request (§4.1a) for heavy/non-standard loads.
6. Customer confirms → payment method authorized (not necessarily charged yet — depends on the §4.5 money-flow choice) → enters the state machine.
7. Dispatch/matching (§4.4).
8. Driver en route → live tracking with ETA.
9. Arrival at pickup → geofence check-in → loading photos → OTP/geofence-verified loading complete.
10. In transit → live tracking continues; customer/driver can message or call via masked number (§8).
11. Arrival at drop → geofence check-in → unloading photos → drop OTP → delivery complete.
12. Payment settles per §4.5; commission + TDS deducted; invoice/e-way bill generated (§7).
13. Both parties rate each other; booking moves to history.

---

## 7. Payments, Tax & Regulatory Compliance (India)
*This is the section most "Porter clone" tutorials skip — and the one most likely to cause real (legal, not just app) errors if skipped.*

### 7.1 Payment Architecture
Covered in §4.5 — use a licensed payment aggregator's marketplace-split feature rather than building your own nodal-account handling unless/until you're independently RBI-authorized.

### 7.2 GST Invoicing — decide who the "supplier" is
Two models — pick one explicitly, since it determines your entire invoicing architecture:
- **Marketplace/agent model:** QuickShift invoices the customer as an intermediary; the transporter is the actual supplier. Simpler for the customer, but each registered transporter's GSTIN needs to appear correctly per transaction.
- **Principal model:** Each transporter invoices the customer directly (their own GSTIN); QuickShift separately invoices the transporter for its commission as QuickShift's own revenue. More paperwork per transaction, cleaner liability separation.
Most India logistics marketplaces use a variant of the second. Confirm with a CA before building the invoicing module — this has real tax exposure, not a UI toggle to fix later.

### 7.3 E-Way Bill
Required once a consignment's declared value crosses ₹50,000 for interstate movement (uniform nationwide), or the applicable intra-state threshold for the origin state — most states use ₹50,000, but several (Delhi, Maharashtra, Rajasthan, Tamil Nadu, and others) go up to ₹1,00,000–₹2,00,000 intra-state, so build a **state-wise threshold table**, not one hardcoded number. Validity is distance-based — 1 day per 200 km for standard cargo, but only **1 day per 20 km for Over-Dimensional Cargo** — directly relevant to Machine Shifting, so long-distance heavy-equipment bookings need their own validity calculation, not the standard formula. Part B (vehicle number) can be skipped under 50 km within the same state, which will cover a lot of your intra-city bookings. Integrate via a GSTN e-way bill API (through a GSP/ASP provider), triggered automatically on threshold crossing — not a manual step for either side.

### 7.4 Category-Specific Permits (the part generic logistics-app tutorials miss)
- **Sand** (under Construction Material): most states regulate sand separately from general GST rules, under state Sand Mining/Transportation/Storage Rules (framed under Section 23-C of the MMDR Act, 1957) — often requiring a state-specific transit e-permit, GPS tracking on the vehicle, and sometimes vehicle marking — **in addition to**, not instead of, the GST e-way bill. Rules vary by state and change often, so treat this as a config table to keep current per launch city, not hardcoded logic.
- **Heavy machinery / oversized loads:** may need police escort or route permission depending on dimensions and state — an ops-team manual decision for Phase 1, not something to automate yet.

### 7.5 SMS/OTP — a Day-1 blocker if missed
Any SMS sent in India — including OTP — requires the sender to be registered on a TRAI-mandated **DLT (Distributed Ledger Technology)** platform (entity registration + sender ID + message template). Without this, your OTP login — a Phase 1 MVP feature — will simply fail to deliver. Start this registration in parallel with development, not after; it typically takes about a week and is a common last-minute launch blocker.

### 7.6 TDS (Section 194-O / new Section 393(1))
0.1% TDS on gross payouts to drivers/transporters once cumulative earnings through the platform cross ₹5 lakh in a financial year, deposited by the 7th of the following month. Build as an automatic ledger entry per payout.

---

## 8. Technology Architecture — Locked (Aviral's stack)

**Mobile:** Flutter · **Backend:** Node.js (Express/NestJS) · **Database:** PostgreSQL · **Cache:** Redis · **Auth:** Firebase OTP · **Maps:** Google Maps · **Notifications:** FCM · **Realtime:** Socket.IO/WebSockets · **Storage:** AWS S3 · **Payments:** Razorpay / PhonePe / Cashfree · **Containerization:** Docker · **Deployment:** AWS/GCP

This is a genuinely strong, production-appropriate stack from someone who's built backend systems before — it already includes both upgrades this document originally had to argue for (Redis and a real-time Socket.IO layer, instead of relying on FCM alone for live tracking), and it adds things this document didn't specify but should have: S3 for the material/KYC/delivery photos that §4.7–§4.8 require, and Docker for repeatable deployments. NestJS specifically is a good call over plain Express for something this size — its structure (modules, dependency injection) holds up better than Express once you have this many roles and state transitions to manage.

Two things to add on top, not instead of:
- **PostGIS** as a PostgreSQL extension — Aviral's stack lists PostgreSQL but not this. The nearest-driver search in §4.4 is a geospatial query; without PostGIS you'd be doing that math in application code, which gets slow and error-prone as driver counts grow. This is a one-line addition to his stack, not a disagreement with it.
- **A job queue** (BullMQ on the Redis he already has) and an **SMS/IVR fallback provider** (Exotel, Gupshup, MSG91) for anything that shouldn't block a user-facing request or that needs to survive poor connectivity at a construction site — notifications, e-way bill generation, TDS ledger entries, document-expiry reminders, call-masking between customer and driver. Ask Aviral if either was assumed but just left off the summary list — a 2–3 year backend dev has very likely used a queue before, it may just not have made the one-page cut.

**Design the driver app offline-first regardless of backend choice** — location pings and status updates should queue locally and sync when connectivity returns, rather than failing silently at a low-signal site. This is a mobile-app decision, not a backend one, so it sits outside Aviral's stack list entirely and is worth raising with whoever builds the Flutter app.

---

## 9. Admin Dashboard

- **Operations:** live bookings map, driver verification queue (with expiry alerts), manual dispatch override for `NO_DRIVER_FOUND`, dispute/claims queue.
- **Pricing & Commission:** base fares, per-km rates, category-wise commission %, coupons — all editable without a code deploy.
- **Reports & Analytics:** bookings by category/city/vehicle, driver utilization, commission revenue, cancellation rate, and average dispatch time (`CUSTOMER_CONFIRMED` → `DRIVER_ASSIGNED`) — this single metric tells you more about marketplace health than almost anything else.
- **Finance:** settlement batches, TDS ledger, GST invoice log, e-way bill log.
- **Customer Support:** complaint queue, refund/credit issuance with an approval limit per agent.
- **Role-based access** throughout, per §3.

---

## 10. Non-Functional Requirements
- **Testing:** automated unit + integration tests for the fare engine and state machine specifically — that's where silent logic errors cause real financial harm — before UI polish.
- **Staged rollout:** soft-launch one pincode/zone with a small, manually-onboarded driver pool before opening signups city-wide (see the discussion below).
- **Monitoring:** error tracking (e.g. Sentry) + structured logs on every state transition and payment event, from day one.
- **Security:** OTP rate-limiting, JWT/session expiry, PII encryption at rest, never storing raw card data (delegate fully to the gateway).
- **Load:** the dispatch/matching query is your highest-frequency, highest-concurrency operation — load-test it specifically.

---

## 11. Development Roadmap (with acceptance criteria)

**Phase 1 — MVP (single city, 1–2 categories)**
Customer app, Driver app, Admin panel, OTP login, full booking flow (§6), live tracking, payments (wallet model, §4.5 Option B, is fine to start), fare engine (§4.1, standard categories only — Machine Shifting quotation can wait), state machine + audit log (§4.3), basic KYC (§5).
*Acceptance criteria:* 100 real bookings completed end-to-end with zero manual database intervention needed to resolve any of them.

**Phase 2**
Corporate/GST accounts, quotation system for heavy machinery (§4.1a), multi-vehicle assignment, GST invoicing (§7.2) + e-way bill integration (§7.3), payment-aggregator split settlement (§4.5 Option A), TDS automation (§7.6), insurance add-on.

**Phase 3**
AI-assisted fare tuning (realistically: a regression model on your own historical trip data refining the base rates in §4.1 — not a black box; needs Phase 1–2 data to even be possible), fleet management tools, multi-city expansion (state-wise e-way bill + permit config becomes critical, §7.3–7.4), web booking portal, empty-leg/return-trip matching (Porter's own growth leaned heavily on this — it raises driver earnings without needing new demand).

---

## 12. Business Vision

QuickShift's goal is a single platform where customers can book vehicles for Home Shifting, Construction Material, Centering/Shuttering, Machinery Transport, and Non-Trading Material — while transporters and drivers receive bookings, and the platform earns commission on every successful one. The model starts local and is built to expand across cities once the core logic above is proven correct in one place.
