import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { BookingEventName, BookingStatusChangedEvent } from '../../booking/events/booking-events';
import { BookingStatus } from '../../booking/booking.enums';
import { InvoiceService } from './invoice.service';

/** Issues the GST invoice when a booking is delivered. Idempotent; failures are recoverable
 * via the admin generate endpoint. */
@Injectable()
export class InvoiceListener {
  private readonly logger = new Logger(InvoiceListener.name);

  constructor(private readonly invoices: InvoiceService) {}

  @OnEvent(BookingEventName.STATUS_CHANGED)
  async onStatusChanged(event: BookingStatusChangedEvent): Promise<void> {
    if (event.to !== BookingStatus.DELIVERED) return;
    try {
      await this.invoices.generateForBooking(event.bookingId);
    } catch (err) {
      this.logger.error(
        `Invoice generation failed for booking ${event.bookingId}: ${(err as Error).message}. ` +
          `Recover via POST /admin/bookings/${event.bookingId}/invoice.`,
      );
    }
  }
}
