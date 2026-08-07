import { CouponType } from '../pricing.enums';
import { FareEngine, FareRate, ResolvedCoupon } from './fare-engine.service';

const engine = new FareEngine();

/** A rate card with simple round numbers to make hand-computation obvious. */
const rate = (over: Partial<FareRate> = {}): FareRate => ({
  baseFare: 100,
  includedKm: 2,
  perKmSlabs: [{ uptoKm: null, perKm: 10 }],
  minimumFare: 0,
  weightSurchargePerTonne: 0,
  freeWeightBaselineKg: 0,
  loadingUnloadingPerLabour: 0,
  freeWaitingMinutes: 0,
  waitingPerMinute: 0,
  nightSurchargePct: 0,
  additionalStopCharge: 0,
  gstPct: 0,
  ...over,
});

describe('FareEngine (§4.1 / §4.5)', () => {
  it('base + slab distance over billable km (distance − includedKm)', () => {
    // 12 km, 2 included → 10 billable × ₹10 = 100; + base 100 = 200
    const b = engine.compute(rate(), { distanceKm: 12 }, 0);
    expect(b.baseFare).toBe(100);
    expect(b.distanceFare).toBe(100);
    expect(b.serviceSubtotal).toBe(200);
    expect(b.customerPayable).toBe(200);
  });

  it('applies multi-slab distance rates correctly', () => {
    // slabs over billable: first 10 km @ ₹10, rest @ ₹5. included 0. distance 30 → 10*10 + 20*5 = 200
    const b = engine.compute(
      rate({
        includedKm: 0,
        perKmSlabs: [
          { uptoKm: 10, perKm: 10 },
          { uptoKm: null, perKm: 5 },
        ],
      }),
      { distanceKm: 30 },
      0,
    );
    expect(b.distanceFare).toBe(200);
  });

  it('ACTUALLY APPLIES the weight surcharge above the free baseline (audit M2 fix)', () => {
    // declared 3000kg, baseline 1000kg → 2 tonnes over × ₹50 = ₹100
    const b = engine.compute(
      rate({ weightSurchargePerTonne: 50, freeWeightBaselineKg: 1000 }),
      { distanceKm: 2, declaredWeightKg: 3000 },
      0,
    );
    expect(b.weightSurcharge).toBe(100);
    // no weight charge when under baseline
    const under = engine.compute(
      rate({ weightSurchargePerTonne: 50, freeWeightBaselineKg: 5000 }),
      { distanceKm: 2, declaredWeightKg: 3000 },
      0,
    );
    expect(under.weightSurcharge).toBe(0);
  });

  it('charges labour, waiting beyond the free window, and additional stops', () => {
    const b = engine.compute(
      rate({
        loadingUnloadingPerLabour: 200,
        freeWaitingMinutes: 15,
        waitingPerMinute: 5,
        additionalStopCharge: 80,
      }),
      { distanceKm: 2, labourCount: 2, waitingMinutes: 25, additionalStops: 1 },
      0,
    );
    expect(b.labour).toBe(400); // 2 × 200
    expect(b.waiting).toBe(50); // (25−15) × 5
    expect(b.additionalStops).toBe(80);
  });

  it('applies the night surcharge as a % of base + distance', () => {
    // base 100 + distance 100 = 200; 10% night = 20
    const b = engine.compute(rate({ nightSurchargePct: 10 }), { distanceKm: 12, isNight: true }, 0);
    expect(b.nightSurcharge).toBe(20);
  });

  it('enforces the minimum-fare floor', () => {
    // tiny trip: base 100 + 0 distance = 100, floor 250 → serviceSubtotal 250
    const b = engine.compute(rate({ minimumFare: 250 }), { distanceKm: 2 }, 0);
    expect(b.minimumFareApplied).toBe(true);
    expect(b.serviceSubtotal).toBe(250);
  });

  it('applies a flat coupon, capped at the subtotal', () => {
    const coupon: ResolvedCoupon = {
      code: 'FLAT50',
      type: CouponType.FLAT,
      value: 50,
      maxDiscount: null,
      minFare: 0,
    };
    const b = engine.compute(rate(), { distanceKm: 12 }, 0, coupon); // subtotal 200
    expect(b.couponApplied).toBe(true);
    expect(b.couponDiscount).toBe(50);
    expect(b.discountedService).toBe(150);
  });

  it('applies a percent coupon and honours the max-discount cap', () => {
    const coupon: ResolvedCoupon = {
      code: 'P20',
      type: CouponType.PERCENT,
      value: 20,
      maxDiscount: 30,
      minFare: 0,
    };
    // 20% of 200 = 40, capped to 30
    const b = engine.compute(rate(), { distanceKm: 12 }, 0, coupon);
    expect(b.couponDiscount).toBe(30);
  });

  it('does not apply a coupon below its minimum fare (soft, with reason)', () => {
    const coupon: ResolvedCoupon = {
      code: 'BIG',
      type: CouponType.FLAT,
      value: 50,
      maxDiscount: null,
      minFare: 500,
    };
    const b = engine.compute(rate(), { distanceKm: 12 }, 0, coupon); // subtotal 200 < 500
    expect(b.couponApplied).toBe(false);
    expect(b.couponReason).toBe('MIN_FARE_NOT_MET');
    expect(b.couponDiscount).toBe(0);
  });

  it('adds GST on the discounted service only, never on pass-through', () => {
    // subtotal 200, GST 18% = 36; pass-through 90 added after, untaxed
    const b = engine.compute(
      rate({ gstPct: 18 }),
      { distanceKm: 12, passThrough: { toll: 50, parking: 40 } },
      0,
    );
    expect(b.gst).toBe(36);
    expect(b.passThrough).toBe(90);
    expect(b.customerPayable).toBe(200 + 36 + 90);
  });

  it('COMMISSION excludes pass-through and GST, and excludes the additional-stop charge (§4.5)', () => {
    // commissionable = base100 + distance100 = 200. stops 80 not in base. commission 10% = 20.
    const b = engine.compute(
      rate({ additionalStopCharge: 80, gstPct: 18 }),
      { distanceKm: 12, additionalStops: 1, passThrough: { toll: 100 } },
      10,
    );
    expect(b.commissionableSubtotal).toBe(200); // excludes the ₹80 stop
    expect(b.commission).toBe(20); // 10% of 200 — not of subtotal+stops+passthrough+gst
  });

  it('a fully-zero rate card yields a zero fare (the unpublished default)', () => {
    const b = engine.compute(
      rate({ baseFare: 0, includedKm: 0, perKmSlabs: [], minimumFare: 0 }),
      { distanceKm: 100 },
      8,
    );
    expect(b.customerPayable).toBe(0);
    expect(b.commission).toBe(0);
  });
});
