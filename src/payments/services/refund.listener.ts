import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BookingEventName, BookingStatusChangedEvent } from '../../booking/events/booking-events';
import { BookingStatus } from '../../booking/booking.enums';
import { BookingEntity } from '../../booking/entities/booking.entity';
import { BookingPaymentStatus } from '../payments.enums';
import { PaymentService } from './payment.service';

/** On cancellation of a PAID booking, refund the customer automatically. */
@Injectable()
export class RefundListener {
  private readonly logger = new Logger(RefundListener.name);

  constructor(
    @InjectRepository(BookingEntity) private readonly bookings: Repository<BookingEntity>,
    private readonly payments: PaymentService,
  ) {}

  @OnEvent(BookingEventName.STATUS_CHANGED)
  async onStatusChanged(event: BookingStatusChangedEvent): Promise<void> {
    if (event.to !== BookingStatus.CANCELLED) return;
    const booking = await this.bookings.findOne({ where: { id: event.bookingId } });
    if (!booking || booking.paymentStatus !== BookingPaymentStatus.PAID) return;
    try {
      await this.payments.refundForBooking(event.bookingId, undefined, 'Booking cancelled');
    } catch (err) {
      this.logger.error(
        `Auto-refund failed for cancelled booking ${event.bookingId}: ${(err as Error).message}`,
      );
    }
  }
}
