import { CompatibilityService, CompatVehicle } from '../../catalog/services/compatibility.service';
import { BookingCompatibilityService } from './booking-compatibility.service';
import { IncompatibilityReason } from '../booking.enums';

const service = new BookingCompatibilityService(new CompatibilityService());

const V = (over: Partial<CompatVehicle> & { code: string; capacityKg: number }): CompatVehicle => ({
  hasCrane: false,
  isEnclosed: false,
  isFlatbed: false,
  maxLengthFt: null,
  ...over,
});

const fleet: CompatVehicle[] = [
  V({ code: 'tata_ace', capacityKg: 750, isEnclosed: true }),
  V({ code: 'pickup', capacityKg: 1500, isFlatbed: true }),
  V({ code: 'truck_14ft', capacityKg: 5000, isEnclosed: true }),
  V({ code: 'truck_17ft', capacityKg: 9000, isEnclosed: true }),
  V({ code: 'hydra', capacityKg: 12000, hasCrane: true, isFlatbed: true }),
  V({ code: 'crane', capacityKg: 20000, hasCrane: true }),
];

const material = (over = {}) => ({
  allowedVehicleTypeCodes: [] as string[],
  needsCraneLoad: false,
  needsWeatherproofing: false,
  oversized: false,
  ...over,
});

describe('BookingCompatibilityService (booking-time hard block)', () => {
  it('passes a compatible, in-capacity choice', () => {
    const v = service.evaluate(material(), fleet[2], 4000, fleet); // 14ft, 5000kg cap
    expect(v.ok).toBe(true);
    expect(v.reason).toBeNull();
  });

  it('rejects OVERWEIGHT and suggests the smallest vehicle that can carry it', () => {
    // cement-like enclosed material, 6000kg into a 5000kg 14ft truck → overweight.
    const v = service.evaluate(material({ needsWeatherproofing: true }), fleet[2], 6000, fleet);
    expect(v.ok).toBe(false);
    expect(v.reason).toBe(IncompatibilityReason.OVERWEIGHT);
    // smallest ENCLOSED vehicle with capacity ≥ 6000 → 17ft (9000kg)
    expect(v.suggestion?.code).toBe('truck_17ft');
  });

  it('rejects REQUIRES_ENCLOSED for weatherproof material on an open vehicle', () => {
    const v = service.evaluate(material({ needsWeatherproofing: true }), fleet[1], 500, fleet); // pickup (open)
    expect(v.ok).toBe(false);
    expect(v.reason).toBe(IncompatibilityReason.REQUIRES_ENCLOSED);
    expect(v.suggestion?.code).toBe('tata_ace'); // smallest enclosed that fits 500kg
  });

  it('rejects REQUIRES_CRANE for crane-load material on a non-crane vehicle', () => {
    const v = service.evaluate(material({ needsCraneLoad: true }), fleet[2], 3000, fleet); // 14ft, no crane
    expect(v.ok).toBe(false);
    expect(v.reason).toBe(IncompatibilityReason.REQUIRES_CRANE);
    expect(v.suggestion?.code).toBe('hydra'); // smallest crane vehicle fitting 3000kg
  });

  it('rejects REQUIRES_FLATBED_OR_LONG for oversized material on a boxy vehicle', () => {
    const v = service.evaluate(material({ oversized: true }), fleet[0], 500, fleet); // tata_ace, not flatbed
    expect(v.ok).toBe(false);
    expect(v.reason).toBe(IncompatibilityReason.REQUIRES_FLATBED_OR_LONG);
    expect(v.suggestion?.code).toBe('pickup'); // smallest flatbed fitting 500kg
  });

  it('rejects NOT_IN_ALLOWLIST when material restricts vehicles', () => {
    const v = service.evaluate(
      material({ allowedVehicleTypeCodes: ['crane'] }),
      fleet[4], // hydra — not in allowlist
      3000,
      fleet,
    );
    expect(v.ok).toBe(false);
    expect(v.reason).toBe(IncompatibilityReason.NOT_IN_ALLOWLIST);
    expect(v.suggestion?.code).toBe('crane');
  });

  it('returns a null suggestion when nothing can carry the weight', () => {
    const v = service.evaluate(material({ needsCraneLoad: true }), fleet[5], 50000, fleet);
    expect(v.ok).toBe(false);
    expect(v.suggestion).toBeNull(); // no crane vehicle reaches 50 tonnes
  });
});
