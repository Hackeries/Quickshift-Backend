import { assessEway, splitGst, financialYear, ewayValidUntil } from './compliance.util';
import { GstTreatment } from '../compliance.enums';
import { toPaise } from '../../settlement/services/settlement-calculator.service';

describe('assessEway (audit H2 — threshold is on GOODS VALUE, not fare)', () => {
  it('requires an e-way bill when goods value meets the threshold', () => {
    const a = assessEway(60000, 'Delhi', 'Haryana', 50000);
    expect(a.required).toBe(true);
    expect(a.isInterstate).toBe(true);
  });

  it('does not require one below the threshold even for a big fare', () => {
    // Fare is irrelevant here — only goods value is tested. A ₹400 fare with ₹10k goods → no EWB.
    const a = assessEway(10000, 'Delhi', 'Delhi', 50000);
    expect(a.required).toBe(false);
    expect(a.isInterstate).toBe(false);
  });

  it('detects intra-state movement (case/space-insensitive)', () => {
    expect(assessEway(60000, ' Delhi ', 'delhi', 50000).isInterstate).toBe(false);
  });

  it('is exactly at-threshold inclusive', () => {
    expect(assessEway(50000, 'AP', 'TS', 50000).required).toBe(true);
  });

  it('never requires one when no goods value is declared', () => {
    expect(assessEway(0, 'Delhi', 'Haryana', 50000).required).toBe(false);
  });
});

describe('splitGst', () => {
  it('interstate → all IGST', () => {
    const s = splitGst(1000, 180, true);
    expect(s.treatment).toBe(GstTreatment.INTER_STATE);
    expect(s.igstPaise).toBe(toPaise(180));
    expect(s.cgstPaise).toBe(0);
    expect(s.sgstPaise).toBe(0);
    expect(s.totalPaise).toBe(toPaise(1180));
  });

  it('intra-state → CGST + SGST that sum exactly to the GST amount', () => {
    const s = splitGst(1000, 180, false);
    expect(s.treatment).toBe(GstTreatment.INTRA_STATE);
    expect(s.cgstPaise + s.sgstPaise).toBe(toPaise(180));
    expect(s.igstPaise).toBe(0);
  });

  it('puts the odd paise on CGST so halves still reconcile', () => {
    // 3 paise GST → cgst 2, sgst 1 (sum 3), never 1.5 each.
    const s = splitGst(0, 0.03, false);
    expect(s.cgstPaise).toBe(2);
    expect(s.sgstPaise).toBe(1);
    expect(s.cgstPaise + s.sgstPaise).toBe(3);
  });
});

describe('financialYear', () => {
  it('April onward belongs to the year that starts it', () => {
    expect(financialYear(new Date('2025-04-01'))).toBe('2025-26');
    expect(financialYear(new Date('2025-12-31'))).toBe('2025-26');
  });
  it('Jan–Mar belongs to the previous FY', () => {
    expect(financialYear(new Date('2026-03-31'))).toBe('2025-26');
    expect(financialYear(new Date('2026-01-15'))).toBe('2025-26');
  });
});

describe('ewayValidUntil', () => {
  it('gives at least one day', () => {
    const from = new Date('2025-06-01T00:00:00Z');
    const until = ewayValidUntil(50, 200, from);
    expect(until.getTime()).toBeGreaterThan(from.getTime());
  });
  it('adds a day per km-per-day slab (rounded up)', () => {
    const from = new Date('2025-06-01T00:00:00Z');
    const until = ewayValidUntil(450, 200, from); // ceil(450/200) = 3 days
    const days = Math.round((until.getTime() - from.getTime()) / 86_400_000);
    expect(days).toBe(3);
  });
});
