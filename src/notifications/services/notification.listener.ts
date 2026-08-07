import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { BookingEventName, BookingStatusChangedEvent } from '../../booking/events/booking-events';
import { BookingStatus } from '../../booking/booking.enums';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BookingEntity } from '../../booking/entities/booking.entity';
import { NotificationService } from './notification.service';

/** Sends push notifications to the customer on key booking milestones. */
@Injectable()
export class NotificationListener {
  constructor(
    @InjectRepository(BookingEntity) private readonly bookings: Repository<BookingEntity>,
    private readonly notifications: NotificationService,
  ) {}

  private readonly copy: Partial<Record<BookingStatus, { title: string; body: string }>> = {
    [BookingStatus.ASSIGNED]: {
      title: 'Driver assigned',
      body: 'A driver has accepted your booking.',
    },
    [BookingStatus.DISPATCHED]: {
      title: 'Driver en route',
      body: 'Your driver is on the way to pickup.',
    },
    [BookingStatus.IN_TRANSIT]: { title: 'In transit', body: 'Your goods are on the way.' },
    [BookingStatus.DELIVERED]: { title: 'Delivered', body: 'Your booking has been delivered.' },
    [BookingStatus.CANCELLED]: { title: 'Booking cancelled', body: 'Your booking was cancelled.' },
  };

  @OnEvent(BookingEventName.STATUS_CHANGED)
  async onStatusChanged(event: BookingStatusChangedEvent): Promise<void> {
    const text = this.copy[event.to];
    if (!text) return;
    const booking = await this.bookings.findOne({ where: { id: event.bookingId } });
    if (!booking) return;
    await this.notifications.notifyUser(booking.customerId, text.title, text.body, {
      bookingId: event.bookingId,
      status: event.to,
    });
  }
}
