import { rate, operationalRates } from './analytics.util';

describe('analytics.util', () => {
  describe('rate', () => {
    it('returns 0 when the whole is 0 (no divide-by-zero)', () => {
      expect(rate(5, 0)).toBe(0);
    });
    it('computes a percentage to 2 dp', () => {
      expect(rate(1, 3)).toBe(33.33);
      expect(rate(1, 4)).toBe(25);
    });
  });

  describe('operationalRates', () => {
    it('derives cancellation and fulfilment rates from the funnel', () => {
      const r = operationalRates({
        total: 100,
        byStatus: { created: 10, assigned: 5, delivered: 70, settled: 5, cancelled: 10 },
      });
      expect(r.cancellationRate).toBe(10);
      expect(r.fulfilmentRate).toBe(75); // delivered 70 + settled 5
    });

    it('is all zeros for an empty funnel', () => {
      const r = operationalRates({ total: 0, byStatus: {} });
      expect(r.cancellationRate).toBe(0);
      expect(r.fulfilmentRate).toBe(0);
    });
  });
});
