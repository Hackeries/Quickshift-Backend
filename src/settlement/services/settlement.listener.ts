import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { BookingEventName, BookingStatusChangedEvent } from '../../booking/events/booking-events';
import { BookingStatus } from '../../booking/booking.enums';
import { SettlementService } from './settlement.service';

/** Settles a booking when it transitions to delivered. Idempotent; failures are recoverable
 * via the admin manual-settle endpoint. */
@Injectable()
export class SettlementListener {
  private readonly logger = new Logger(SettlementListener.name);

  constructor(private readonly settlement: SettlementService) {}

  @OnEvent(BookingEventName.STATUS_CHANGED)
  async onStatusChanged(event: BookingStatusChangedEvent): Promise<void> {
    if (event.to !== BookingStatus.DELIVERED) return;
    try {
      await this.settlement.settleBooking(event.bookingId);
    } catch (err) {
      this.logger.error(
        `Auto-settlement failed for booking ${event.bookingId}: ${(err as Error).message}. ` +
          `Recover via POST /admin/bookings/${event.bookingId}/settle.`,
      );
    }
  }
}
