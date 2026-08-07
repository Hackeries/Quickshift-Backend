import { Injectable } from '@nestjs/common';
import { CouponType } from '../pricing.enums';

/** Numeric rate card (all money in ₹, already converted from DB strings). */
export interface FareRate {
  baseFare: number;
  includedKm: number;
  perKmSlabs: Array<{ uptoKm: number | null; perKm: number }>;
  minimumFare: number;
  weightSurchargePerTonne: number;
  freeWeightBaselineKg: number;
  loadingUnloadingPerLabour: number;
  freeWaitingMinutes: number;
  waitingPerMinute: number;
  nightSurchargePct: number;
  additionalStopCharge: number;
  gstPct: number;
}

export interface FareInput {
  distanceKm: number;
  declaredWeightKg?: number;
  labourCount?: number;
  waitingMinutes?: number;
  additionalStops?: number;
  isNight?: boolean;
  passThrough?: { toll?: number; parking?: number; permit?: number };
}

export interface ResolvedCoupon {
  code: string;
  type: CouponType;
  value: number;
  maxDiscount: number | null;
  minFare: number;
}

export interface FareBreakdown {
  baseFare: number;
  distanceFare: number;
  weightSurcharge: number;
  labour: number;
  waiting: number;
  additionalStops: number;
  nightSurcharge: number;
  commissionableSubtotal: number;
  serviceSubtotal: number;
  minimumFareApplied: boolean;
  couponCode: string | null;
  couponApplied: boolean;
  couponReason: string | null;
  couponDiscount: number;
  discountedService: number;
  passThrough: number;
  gst: number;
  customerPayable: number;
  commissionPct: number;
  commission: number;
}

const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

/**
 * Pure implementation of the §4.1 fare formula and §4.5 commission base. No DB, no I/O —
 * every branch is unit-tested, because this is exactly where silent money bugs hide.
 *
 * Formula-structure choices the spec leaves open (documented; all rates/percentages come
 * from config, nothing invented):
 *   - Distance slabs apply over BILLABLE km = max(0, distance − includedKm).
 *   - Weight surcharge = max(0, declaredKg − freeBaselineKg)/1000 × perTonne (audit M2 fix:
 *     the surcharge is actually applied).
 *   - Night surcharge = nightPct% × (base + distance).
 *   - Minimum-fare floor applies to the service subtotal, before coupon.
 *   - GST = gstPct% × discounted service (pass-through excluded from GST).
 *   - Commission base = base+distance+weight+labour+waiting+night (the §4.5 enumeration,
 *     which does NOT list the additional-stop charge), on pre-coupon component values;
 *     excludes pass-through and GST.
 */
@Injectable()
export class FareEngine {
  private distanceFare(rate: FareRate, distanceKm: number): number {
    const billable = Math.max(0, distanceKm - rate.includedKm);
    if (billable <= 0 || rate.perKmSlabs.length === 0) return 0;
    let cursor = 0;
    let charged = 0;
    for (const slab of rate.perKmSlabs) {
      const top = slab.uptoKm ?? Number.POSITIVE_INFINITY;
      const span = Math.min(top, billable) - cursor;
      if (span > 0) {
        charged += span * slab.perKm;
        cursor = Math.min(top, billable);
      }
      if (cursor >= billable) break;
    }
    return charged;
  }

  private couponDiscount(
    coupon: ResolvedCoupon | null,
    serviceSubtotal: number,
  ): { discount: number; applied: boolean; reason: string | null } {
    if (!coupon) return { discount: 0, applied: false, reason: null };
    if (serviceSubtotal < coupon.minFare) {
      return { discount: 0, applied: false, reason: 'MIN_FARE_NOT_MET' };
    }
    let discount =
      coupon.type === CouponType.FLAT ? coupon.value : (serviceSubtotal * coupon.value) / 100;
    if (coupon.maxDiscount != null) discount = Math.min(discount, coupon.maxDiscount);
    discount = Math.min(discount, serviceSubtotal);
    return { discount, applied: discount > 0, reason: null };
  }

  compute(
    rate: FareRate,
    input: FareInput,
    commissionPct: number,
    coupon: ResolvedCoupon | null = null,
  ): FareBreakdown {
    const baseFare = rate.baseFare;
    const distanceFare = this.distanceFare(rate, input.distanceKm);

    const overKg = Math.max(0, (input.declaredWeightKg ?? 0) - rate.freeWeightBaselineKg);
    const weightSurcharge = (overKg / 1000) * rate.weightSurchargePerTonne;

    const labour = (input.labourCount ?? 0) * rate.loadingUnloadingPerLabour;

    const billableWaiting = Math.max(0, (input.waitingMinutes ?? 0) - rate.freeWaitingMinutes);
    const waiting = billableWaiting * rate.waitingPerMinute;

    const additionalStops = (input.additionalStops ?? 0) * rate.additionalStopCharge;

    const nightSurcharge = input.isNight
      ? ((baseFare + distanceFare) * rate.nightSurchargePct) / 100
      : 0;

    const commissionableSubtotal =
      baseFare + distanceFare + weightSurcharge + labour + waiting + nightSurcharge;

    const rawServiceSubtotal = commissionableSubtotal + additionalStops;
    const minimumFareApplied = rawServiceSubtotal < rate.minimumFare;
    const serviceSubtotal = Math.max(rawServiceSubtotal, rate.minimumFare);

    const { discount, applied, reason } = this.couponDiscount(coupon, serviceSubtotal);
    const discountedService = serviceSubtotal - discount;

    const pt = input.passThrough ?? {};
    const passThrough = (pt.toll ?? 0) + (pt.parking ?? 0) + (pt.permit ?? 0);

    const gst = (discountedService * rate.gstPct) / 100;
    const customerPayable = discountedService + passThrough + gst;

    const commission = (commissionableSubtotal * commissionPct) / 100;

    return {
      baseFare: round2(baseFare),
      distanceFare: round2(distanceFare),
      weightSurcharge: round2(weightSurcharge),
      labour: round2(labour),
      waiting: round2(waiting),
      additionalStops: round2(additionalStops),
      nightSurcharge: round2(nightSurcharge),
      commissionableSubtotal: round2(commissionableSubtotal),
      serviceSubtotal: round2(serviceSubtotal),
      minimumFareApplied,
      couponCode: coupon?.code ?? null,
      couponApplied: applied,
      couponReason: reason,
      couponDiscount: round2(discount),
      discountedService: round2(discountedService),
      passThrough: round2(passThrough),
      gst: round2(gst),
      customerPayable: round2(customerPayable),
      commissionPct,
      commission: round2(commission),
    };
  }
}
