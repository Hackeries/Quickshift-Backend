import { Injectable } from '@nestjs/common';
import { FareBreakdown, FareEngine, FareInput, ResolvedCoupon } from './fare-engine.service';
import { PricingService } from './pricing.service';
import { CommissionService } from './commission.service';
import { CouponService } from './coupon.service';

export interface QuoteRequest extends FareInput {
  vehicleTypeCode: string;
  categoryCode: string;
  couponCode?: string;
}

export interface QuoteResult {
  pricingVersionId: string;
  breakdown: FareBreakdown;
}

/**
 * Resolves the active rate (RATES_NOT_CONFIGURED if none), the category commission %, and
 * any coupon, then runs the pure FareEngine. Two entry points:
 *   - preview(): customer-facing — commission stripped from the returned breakdown.
 *   - simulate(): admin — full breakdown including commission.
 */
@Injectable()
export class QuoteService {
  constructor(
    private readonly engine: FareEngine,
    private readonly pricing: PricingService,
    private readonly commission: CommissionService,
    private readonly coupons: CouponService,
  ) {}

  private async build(req: QuoteRequest): Promise<QuoteResult> {
    const { version, rate } = await this.pricing.resolveActiveRate(req.vehicleTypeCode);
    const commissionPct = await this.commission.resolvePct(req.categoryCode);

    let coupon: ResolvedCoupon | null = null;
    if (req.couponCode) {
      coupon = await this.coupons.resolveForCode(req.couponCode);
    }

    const breakdown = this.engine.compute(
      rate,
      {
        distanceKm: req.distanceKm,
        declaredWeightKg: req.declaredWeightKg,
        labourCount: req.labourCount,
        waitingMinutes: req.waitingMinutes,
        additionalStops: req.additionalStops,
        isNight: req.isNight,
        passThrough: req.passThrough,
      },
      commissionPct,
      coupon,
    );

    return { pricingVersionId: version.id, breakdown };
  }

  /** Admin simulator — full breakdown, commission included. */
  async simulate(req: QuoteRequest): Promise<QuoteResult> {
    return this.build(req);
  }

  /** Customer preview — commission fields stripped out. */
  async preview(req: QuoteRequest): Promise<{
    pricingVersionId: string;
    breakdown: Omit<FareBreakdown, 'commission' | 'commissionPct'>;
  }> {
    const { pricingVersionId, breakdown } = await this.build(req);
    const { commission, commissionPct, ...customerFacing } = breakdown;
    void commission;
    void commissionPct;
    return { pricingVersionId, breakdown: customerFacing };
  }
}
