import { Injectable } from '@nestjs/common';

/** The subset of a vehicle type the compatibility rules read. */
export interface CompatVehicle {
  code: string;
  capacityKg: number;
  hasCrane: boolean;
  isEnclosed: boolean;
  isFlatbed: boolean;
  maxLengthFt: number | null;
}

/** The subset of a material the compatibility rules read. */
export interface CompatMaterial {
  allowedVehicleTypeCodes: string[];
  needsCraneLoad: boolean;
  needsWeatherproofing: boolean;
  oversized: boolean;
}

const OVERSIZED_MIN_LENGTH_FT = 22;

/**
 * Implements the §4.2 vehicle–material compatibility matrix as pure, data-driven rules.
 *
 * A vehicle is compatible with a material when ALL hold:
 *   1. it is in the material's allowlist (when the allowlist is non-empty);
 *   2. needs_crane_load       ⇒ has_crane;
 *   3. needs_weatherproofing  ⇒ is_enclosed;
 *   4. oversized              ⇒ is_flatbed OR max_length_ft ≥ 22.
 *
 * Overweight (declared weight > capacity) is applied at booking time in M5 with the
 * declared weight; this resolver answers "which vehicle *types* can carry this material
 * at all", sorted by capacity ascending so M5 can pick the smallest compatible vehicle.
 *
 * Pure and side-effect free — this is exactly the kind of config-driven logic the audit
 * flagged as needing tests, so it lives apart from any DB access.
 */
@Injectable()
export class CompatibilityService {
  isCompatible(material: CompatMaterial, vehicle: CompatVehicle): boolean {
    if (
      material.allowedVehicleTypeCodes.length > 0 &&
      !material.allowedVehicleTypeCodes.includes(vehicle.code)
    ) {
      return false;
    }
    if (material.needsCraneLoad && !vehicle.hasCrane) return false;
    if (material.needsWeatherproofing && !vehicle.isEnclosed) return false;
    if (material.oversized) {
      const longEnough =
        vehicle.maxLengthFt !== null && vehicle.maxLengthFt >= OVERSIZED_MIN_LENGTH_FT;
      if (!vehicle.isFlatbed && !longEnough) return false;
    }
    return true;
  }

  /** All compatible vehicles, sorted by capacity ascending (smallest first). */
  compatibleVehicles(material: CompatMaterial, vehicles: CompatVehicle[]): CompatVehicle[] {
    return vehicles
      .filter((v) => this.isCompatible(material, v))
      .sort((a, b) => a.capacityKg - b.capacityKg);
  }

  /** The smallest compatible vehicle, or null if none — the M5 suggestion primitive. */
  smallestCompatible(material: CompatMaterial, vehicles: CompatVehicle[]): CompatVehicle | null {
    const list = this.compatibleVehicles(material, vehicles);
    return list.length > 0 ? list[0] : null;
  }
}
