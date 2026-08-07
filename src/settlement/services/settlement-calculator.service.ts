import { Injectable } from '@nestjs/common';
import { FareBreakdown } from '../../pricing/services/fare-engine.service';

export interface SettlementAmounts {
  /** Driver's service earning + reimbursement, in paise. */
  grossEarningPaise: number;
  servicePaise: number;
  reimbursementPaise: number;
  commissionPaise: number;
  netBeforeTdsPaise: number;
  tdsPaise: number;
  netEarningPaise: number;
  tdsRatePct: number;
}

/** Rupees → integer paise (minor units). */
export const toPaise = (rupees: number): number => Math.round(rupees * 100);
/** Integer paise → rupees (display only). */
export const toRupees = (paise: number): number => paise / 100;

/**
 * Pure driver-settlement math, in integer paise (no floating point). Computed ONLY from the
 * frozen fare snapshot — settlement never re-prices a delivered trip.
 *
 * ┌─ FORMULA (confirm against Master Spec §6/§7; all choices are isolated here and trivial to
 * │  change if your payout model differs):
 * │    service        = serviceSubtotal      (pre-coupon, post-floor — platform absorbs the
 * │                                            coupon as a marketing cost; the driver is made
 * │                                            whole on the full service fare)
 * │    reimbursement  = passThrough          (toll/parking/permit returned to the driver at
 * │                                            actuals, zero margin)
 * │    gross          = service + reimbursement
 * │    commission     = breakdown.commission (frozen; §4.5 base, excludes pass-through & GST)
 * │    netBeforeTds   = gross − commission
 * │    tds            = round(netBeforeTds × tdsRatePct%)   (tdsRatePct from company settings,
 * │                                                          default 0 = disabled)
 * │    net            = netBeforeTds − tds
 * │  GST is excluded from the driver's earning (it is tax collected for remittance, not
 * │  driver income).
 * └─
 */
@Injectable()
export class SettlementCalculator {
  compute(breakdown: FareBreakdown, tdsRatePct: number): SettlementAmounts {
    const servicePaise = toPaise(breakdown.serviceSubtotal);
    const reimbursementPaise = toPaise(breakdown.passThrough);
    const grossEarningPaise = servicePaise + reimbursementPaise;
    const commissionPaise = toPaise(breakdown.commission);
    const netBeforeTdsPaise = grossEarningPaise - commissionPaise;
    const tdsPaise = Math.round((netBeforeTdsPaise * tdsRatePct) / 100);
    const netEarningPaise = netBeforeTdsPaise - tdsPaise;
    return {
      grossEarningPaise,
      servicePaise,
      reimbursementPaise,
      commissionPaise,
      netBeforeTdsPaise,
      tdsPaise,
      netEarningPaise,
      tdsRatePct,
    };
  }
}
