import { SettlementCalculator, toPaise } from './settlement-calculator.service';
import { FareBreakdown } from '../../pricing/services/fare-engine.service';

const calc = new SettlementCalculator();

/** A frozen breakdown with the fields settlement reads. */
const breakdown = (over: Partial<FareBreakdown> = {}): FareBreakdown => ({
  baseFare: 100,
  distanceFare: 100,
  weightSurcharge: 100,
  labour: 0,
  waiting: 0,
  additionalStops: 0,
  nightSurcharge: 0,
  commissionableSubtotal: 300,
  serviceSubtotal: 300,
  minimumFareApplied: false,
  couponCode: null,
  couponApplied: false,
  couponReason: null,
  couponDiscount: 0,
  discountedService: 300,
  passThrough: 0,
  gst: 54,
  customerPayable: 354,
  commissionPct: 8,
  commission: 24,
  ...over,
});

describe('SettlementCalculator (driver payout math, integer paise)', () => {
  it('with TDS 0: net = service + reimbursement − commission', () => {
    const a = calc.compute(breakdown(), 0);
    // service 300 − commission 24 = 276; no TDS.
    expect(a.grossEarningPaise).toBe(toPaise(300));
    expect(a.commissionPaise).toBe(toPaise(24));
    expect(a.tdsPaise).toBe(0);
    expect(a.netEarningPaise).toBe(toPaise(276));
  });

  it('includes pass-through as reimbursement, GST never touches the driver', () => {
    const a = calc.compute(breakdown({ passThrough: 90, gst: 70 }), 0);
    // gross = service 300 + passThrough 90 = 390; − commission 24 = 366. GST 70 ignored.
    expect(a.reimbursementPaise).toBe(toPaise(90));
    expect(a.grossEarningPaise).toBe(toPaise(390));
    expect(a.netEarningPaise).toBe(toPaise(366));
  });

  it('applies a configured TDS rate on the net-before-TDS base', () => {
    const a = calc.compute(breakdown(), 2); // 2% TDS
    // netBeforeTds = 300 − 24 = 276; TDS 2% of 276 = 5.52 → 552 paise; net = 27048 paise.
    expect(a.netBeforeTdsPaise).toBe(toPaise(276));
    expect(a.tdsPaise).toBe(552);
    expect(a.netEarningPaise).toBe(toPaise(276) - 552);
  });

  it('rounds TDS to the nearest paise (no floating drift)', () => {
    // netBeforeTds = 333.33 − 0 = 333.33; 1% = 3.3333 → 333 paise.
    const a = calc.compute(
      breakdown({ serviceSubtotal: 333.33, commission: 0, commissionableSubtotal: 333.33 }),
      1,
    );
    expect(a.tdsPaise).toBe(333);
    expect(a.netEarningPaise).toBe(toPaise(333.33) - 333);
  });

  it('a zero fare settles to zero (nothing owed)', () => {
    const a = calc.compute(
      breakdown({ serviceSubtotal: 0, commission: 0, passThrough: 0, commissionableSubtotal: 0 }),
      5,
    );
    expect(a.grossEarningPaise).toBe(0);
    expect(a.netEarningPaise).toBe(0);
    expect(a.tdsPaise).toBe(0);
  });

  it('the component parts always reconcile to net earning', () => {
    const a = calc.compute(breakdown({ passThrough: 50 }), 2);
    // net === service + reimbursement − commission − tds
    expect(a.netEarningPaise).toBe(
      a.servicePaise + a.reimbursementPaise - a.commissionPaise - a.tdsPaise,
    );
  });
});
