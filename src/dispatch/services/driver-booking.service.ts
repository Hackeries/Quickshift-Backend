import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AppException } from '../../common/errors/app-exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { BookingEntity } from '../../booking/entities/booking.entity';
import { BookingStatus } from '../../booking/booking.enums';
import { BookingTransitionService } from '../../booking/services/booking-transition.service';
import { DriverService } from './driver.service';

/**
 * Driver-side trip progress. Each transition is scoped to the ASSIGNED driver — a driver can
 * only advance their own booking — and goes through the M6 state machine, so illegal jumps are
 * impossible and every step is audited in history.
 */
@Injectable()
export class DriverBookingService {
  constructor(
    @InjectRepository(BookingEntity) private readonly bookings: Repository<BookingEntity>,
    private readonly drivers: DriverService,
    private readonly transitions: BookingTransitionService,
  ) {}

  private async assertAssigned(userId: string, bookingId: string) {
    const driver = await this.drivers.getByUserId(userId);
    const booking = await this.bookings.findOne({ where: { id: bookingId } });
    if (!booking)
      throw new AppException(ErrorCode.BOOKING_NOT_FOUND, { message: 'Booking not found.' });
    if (booking.assignedDriverId !== driver.id) {
      throw new AppException(ErrorCode.NOT_ASSIGNED_DRIVER, {
        message: 'You are not the assigned driver for this booking.',
      });
    }
    return { driver, booking };
  }

  private advance(
    userId: string,
    bookingId: string,
    to: BookingStatus,
    expectedFrom: BookingStatus[],
  ) {
    return this.assertAssigned(userId, bookingId).then(({ driver }) =>
      this.transitions.transition(
        bookingId,
        to,
        { type: 'driver', id: driver.id },
        { expectedFrom },
      ),
    );
  }

  dispatch(userId: string, bookingId: string) {
    return this.advance(userId, bookingId, BookingStatus.DISPATCHED, [BookingStatus.ASSIGNED]);
  }

  pickup(userId: string, bookingId: string) {
    return this.advance(userId, bookingId, BookingStatus.IN_TRANSIT, [BookingStatus.DISPATCHED]);
  }

  deliver(userId: string, bookingId: string) {
    return this.advance(userId, bookingId, BookingStatus.DELIVERED, [BookingStatus.IN_TRANSIT]);
  }

  async listAssigned(userId: string) {
    const driver = await this.drivers.getByUserId(userId);
    return this.bookings.find({
      where: { assignedDriverId: driver.id },
      order: { createdAt: 'DESC' },
    });
  }
}
