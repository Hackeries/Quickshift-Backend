import { Injectable } from '@nestjs/common';
import {
  CompatibilityService,
  CompatMaterial,
  CompatVehicle,
} from '../../catalog/services/compatibility.service';
import { IncompatibilityReason } from '../booking.enums';

export interface BookabilityVerdict {
  ok: boolean;
  reason: IncompatibilityReason | null;
  /** Smallest vehicle that is BOTH matrix-compatible and heavy enough, or null if none. */
  suggestion: { code: string; capacityKg: number } | null;
}

/**
 * Enforces §4.2 at booking time using the declared weight — the hard block the previous
 * build silently skipped (audit H1's downstream consequence). Pure and unit-tested.
 *
 * Order of checks: matrix compatibility first (crane/enclosed/flatbed/allowlist), then
 * capacity. Either failure returns the reason plus the smallest vehicle that would actually
 * work, so the app can offer a one-tap fix.
 */
@Injectable()
export class BookingCompatibilityService {
  constructor(private readonly compatibility: CompatibilityService) {}

  private incompatibilityReason(m: CompatMaterial, v: CompatVehicle): IncompatibilityReason | null {
    if (m.allowedVehicleTypeCodes.length > 0 && !m.allowedVehicleTypeCodes.includes(v.code)) {
      return IncompatibilityReason.NOT_IN_ALLOWLIST;
    }
    if (m.needsCraneLoad && !v.hasCrane) return IncompatibilityReason.REQUIRES_CRANE;
    if (m.needsWeatherproofing && !v.isEnclosed) return IncompatibilityReason.REQUIRES_ENCLOSED;
    if (m.oversized) {
      const longEnough = v.maxLengthFt !== null && v.maxLengthFt >= 22;
      if (!v.isFlatbed && !longEnough) return IncompatibilityReason.REQUIRES_FLATBED_OR_LONG;
    }
    return null;
  }

  /** The smallest vehicle that is matrix-compatible AND can carry the declared weight. */
  private suggest(
    material: CompatMaterial,
    declaredWeightKg: number,
    fleet: CompatVehicle[],
  ): { code: string; capacityKg: number } | null {
    const capable = this.compatibility
      .compatibleVehicles(material, fleet)
      .filter((v) => v.capacityKg >= declaredWeightKg)
      .sort((a, b) => a.capacityKg - b.capacityKg);
    return capable.length > 0 ? { code: capable[0].code, capacityKg: capable[0].capacityKg } : null;
  }

  evaluate(
    material: CompatMaterial,
    chosen: CompatVehicle,
    declaredWeightKg: number,
    fleet: CompatVehicle[],
  ): BookabilityVerdict {
    const reason = this.incompatibilityReason(material, chosen);
    if (reason) {
      return { ok: false, reason, suggestion: this.suggest(material, declaredWeightKg, fleet) };
    }
    if (declaredWeightKg > chosen.capacityKg) {
      return {
        ok: false,
        reason: IncompatibilityReason.OVERWEIGHT,
        suggestion: this.suggest(material, declaredWeightKg, fleet),
      };
    }
    return { ok: true, reason: null, suggestion: null };
  }
}
