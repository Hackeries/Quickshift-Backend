import { Injectable } from '@nestjs/common';
import { CompanySettingsService } from '../../catalog/services/company-settings.service';
import { BookingEntity } from '../entities/booking.entity';
import { BookingStatus } from '../booking.enums';

export interface CancellationQuote {
  free: boolean;
  /** Fee in rupees (0 when free). */
  fee: number;
  reason: string;
  /** The driver who would be compensated (null pre-assignment). */
  driverId: string | null;
}

/**
 * Stage-based cancellation policy (Uber/Porter model): free before assignment or within a
 * configurable grace window; a fee once a driver is committed, rising by stage. All amounts
 * come from company settings and default to 0 (free) — no fee number is invented. The fee is
 * flat + a percentage of the service subtotal (from the frozen fare snapshot).
 */
@Injectable()
export class CancellationPolicyService {
  constructor(private readonly companySettings: CompanySettingsService) {}

  async quote(booking: BookingEntity, now: Date = new Date()): Promise<CancellationQuote> {
    const s = await this.companySettings.get();

    // Free before a driver is committed.
    if (booking.status === BookingStatus.CREATED) {
      return { free: true, fee: 0, reason: 'Pre-assignment cancellation is free.', driverId: null };
    }

    // Free within the grace window after creation, regardless of stage.
    const windowSec = s.cancellationFreeWindowSeconds;
    if (windowSec > 0) {
      const ageSec = (now.getTime() - new Date(booking.createdAt).getTime()) / 1000;
      if (ageSec <= windowSec) {
        return {
          free: true,
          fee: 0,
          reason: `Within the ${windowSec}s free-cancellation window.`,
          driverId: booking.assignedDriverId,
        };
      }
    }

    const service = Number(booking.fareBreakdown.serviceSubtotal);
    let flat = 0;
    let pct = 0;
    if (booking.status === BookingStatus.ASSIGNED) {
      flat = Number(s.cancelAssignedFee);
      pct = Number(s.cancelAssignedFeePct);
    } else if (booking.status === BookingStatus.DISPATCHED) {
      flat = Number(s.cancelDispatchedFee);
      pct = Number(s.cancelDispatchedFeePct);
    }

    const fee = Math.round((flat + (service * pct) / 100) * 100) / 100;
    if (fee <= 0) {
      return {
        free: true,
        fee: 0,
        reason: 'No cancellation fee configured for this stage.',
        driverId: booking.assignedDriverId,
      };
    }
    return {
      free: false,
      fee,
      reason: `Cancellation fee for a "${booking.status}" booking.`,
      driverId: booking.assignedDriverId,
    };
  }
}
