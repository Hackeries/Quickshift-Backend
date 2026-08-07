import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { BookingEventName, BookingStatusChangedEvent } from '../events/booking-events';
import { BookingStatus } from '../booking.enums';
import { BookingOtpService } from './booking-otp.service';

/** Generates pickup + drop OTPs the moment a booking is assigned to a driver. */
@Injectable()
export class BookingOtpListener {
  private readonly logger = new Logger(BookingOtpListener.name);

  constructor(private readonly otps: BookingOtpService) {}

  @OnEvent(BookingEventName.STATUS_CHANGED)
  async onStatusChanged(event: BookingStatusChangedEvent): Promise<void> {
    if (event.to !== BookingStatus.ASSIGNED) return;
    try {
      await this.otps.generateForBooking(event.bookingId);
    } catch (err) {
      this.logger.error(
        `OTP generation failed for booking ${event.bookingId}: ${(err as Error).message}`,
      );
    }
  }
}
