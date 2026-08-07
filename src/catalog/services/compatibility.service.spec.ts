import { CompatibilityService, CompatMaterial, CompatVehicle } from './compatibility.service';

const service = new CompatibilityService();

const V = (over: Partial<CompatVehicle> & { code: string; capacityKg: number }): CompatVehicle => ({
  hasCrane: false,
  isEnclosed: false,
  isFlatbed: false,
  maxLengthFt: null,
  ...over,
});

const M = (over: Partial<CompatMaterial> = {}): CompatMaterial => ({
  allowedVehicleTypeCodes: [],
  needsCraneLoad: false,
  needsWeatherproofing: false,
  oversized: false,
  ...over,
});

const fleet: CompatVehicle[] = [
  V({ code: 'tata_ace', capacityKg: 750, isEnclosed: true }),
  V({ code: 'pickup', capacityKg: 1500, isFlatbed: true }),
  V({ code: 'truck_14ft', capacityKg: 5000, isEnclosed: true }),
  V({ code: 'trailer', capacityKg: 15000, isFlatbed: true, maxLengthFt: 22 }),
  V({ code: 'hydra', capacityKg: 12000, hasCrane: true, isFlatbed: true }),
  V({ code: 'crane', capacityKg: 20000, hasCrane: true }),
];

describe('CompatibilityService (§4.2 matrix)', () => {
  it('with no flags, every vehicle is compatible; sorted smallest-first', () => {
    const result = service.compatibleVehicles(M(), fleet);
    expect(result.map((v) => v.code)).toEqual([
      'tata_ace',
      'pickup',
      'truck_14ft',
      'hydra',
      'trailer',
      'crane',
    ]);
  });

  it('needs_weatherproofing → only enclosed vehicles (the cement case)', () => {
    const result = service.compatibleVehicles(M({ needsWeatherproofing: true }), fleet);
    expect(result.map((v) => v.code)).toEqual(['tata_ace', 'truck_14ft']);
  });

  it('needs_crane_load → only crane vehicles (the machine case)', () => {
    const result = service.compatibleVehicles(M({ needsCraneLoad: true }), fleet);
    expect(result.map((v) => v.code).sort()).toEqual(['crane', 'hydra']);
  });

  it('oversized → flatbed OR length ≥ 22ft', () => {
    const result = service.compatibleVehicles(M({ oversized: true }), fleet);
    // pickup(flatbed), hydra(flatbed), trailer(flatbed/22ft). crane is neither.
    expect(result.map((v) => v.code).sort()).toEqual(['hydra', 'pickup', 'trailer']);
  });

  it('an allowlist restricts to listed codes only', () => {
    const result = service.compatibleVehicles(
      M({ allowedVehicleTypeCodes: ['truck_14ft', 'trailer'] }),
      fleet,
    );
    expect(result.map((v) => v.code)).toEqual(['truck_14ft', 'trailer']);
  });

  it('combined flags intersect (crane AND oversized → hydra only, not crane)', () => {
    // crane has hasCrane but is neither flatbed nor ≥22ft, so it fails oversized.
    const result = service.compatibleVehicles(M({ needsCraneLoad: true, oversized: true }), fleet);
    expect(result.map((v) => v.code)).toEqual(['hydra']);
  });

  it('smallestCompatible returns the lowest-capacity match, or null', () => {
    expect(service.smallestCompatible(M({ needsWeatherproofing: true }), fleet)?.code).toBe(
      'tata_ace',
    );
    const noneFit = service.smallestCompatible(M({ needsCraneLoad: true }), [
      V({ code: 'pickup', capacityKg: 1500 }),
    ]);
    expect(noneFit).toBeNull();
  });
});
