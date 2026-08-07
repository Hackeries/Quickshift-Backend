import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { BookingEventName, BookingCreatedEvent } from '../../booking/events/booking-events';
import { DispatchService } from '../services/dispatch.service';

/**
 * Bridges the booking domain to dispatch. When a booking is created for immediate service,
 * kick off dispatch. Scheduled bookings are left for a future scheduler (their dispatch
 * should start near scheduledAt) — noted rather than silently dispatched early.
 */
@Injectable()
export class DispatchListener {
  private readonly logger = new Logger(DispatchListener.name);

  constructor(private readonly dispatch: DispatchService) {}

  @OnEvent(BookingEventName.CREATED)
  async onBookingCreated(event: BookingCreatedEvent): Promise<void> {
    if (event.scheduledAt) {
      this.logger.log(
        `Booking ${event.bookingId} is scheduled; deferring dispatch (scheduler TBD).`,
      );
      return;
    }
    try {
      await this.dispatch.offerNext(event.bookingId);
    } catch (err) {
      // Never let a dispatch failure break booking creation; log for ops follow-up.
      this.logger.error(
        `Dispatch kickoff failed for booking ${event.bookingId}: ${(err as Error).message}`,
      );
    }
  }
}
