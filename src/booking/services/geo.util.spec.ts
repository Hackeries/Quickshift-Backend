import { haversineKm, estimatedRoadKm, distanceCacheKey } from './geo.util';

describe('geo.util', () => {
  // Delhi (Connaught Place) → Gurugram, ~24 km straight line.
  const cp = { lat: 28.6139, lng: 77.209 };
  const ggn = { lat: 28.4595, lng: 77.0266 };

  describe('haversineKm', () => {
    it('is zero for identical points', () => {
      expect(haversineKm(cp, cp)).toBeCloseTo(0, 5);
    });

    it('computes a sane straight-line distance (CP → Gurugram ≈ 24 km)', () => {
      const d = haversineKm(cp, ggn);
      expect(d).toBeGreaterThan(20);
      expect(d).toBeLessThan(30);
    });

    it('is symmetric', () => {
      expect(haversineKm(cp, ggn)).toBeCloseTo(haversineKm(ggn, cp), 6);
    });
  });

  describe('estimatedRoadKm', () => {
    it('is always at least the straight-line distance (road factor ≥ 1)', () => {
      const straight = haversineKm(cp, ggn);
      const road = estimatedRoadKm(cp, ggn, 1.3);
      expect(road).toBeGreaterThanOrEqual(straight);
    });

    it('applies the road factor', () => {
      const straight = haversineKm(cp, ggn);
      const road = estimatedRoadKm(cp, ggn, 1.3);
      expect(road).toBeCloseTo(Math.round(straight * 1.3 * 100) / 100, 2);
    });
  });

  describe('distanceCacheKey', () => {
    it('is stable for near-identical coordinates (rounded to ~100m)', () => {
      const a = distanceCacheKey({ lat: 28.61391, lng: 77.20901 }, ggn);
      const b = distanceCacheKey({ lat: 28.61388, lng: 77.20904 }, ggn);
      expect(a).toBe(b);
    });

    it('differs for clearly different trips', () => {
      expect(distanceCacheKey(cp, ggn)).not.toBe(distanceCacheKey(ggn, cp));
    });
  });
});
