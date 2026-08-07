import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AppException } from '../../common/errors/app-exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { BookingEntity } from '../../booking/entities/booking.entity';
import { BookingStatus } from '../../booking/booking.enums';
import { DriverProfileEntity } from '../../dispatch/entities/driver-profile.entity';
import { DriverService } from '../../dispatch/services/driver.service';
import { RatingEntity } from '../entities/rating.entity';

@Injectable()
export class RatingService {
  constructor(
    @InjectRepository(RatingEntity) private readonly ratings: Repository<RatingEntity>,
    @InjectRepository(BookingEntity) private readonly bookings: Repository<BookingEntity>,
    private readonly dataSource: DataSource,
    private readonly drivers: DriverService,
  ) {}

  private ratable(status: BookingStatus): boolean {
    return status === BookingStatus.DELIVERED || status === BookingStatus.SETTLED;
  }

  /** Customer rates the driver of a delivered booking. Updates the driver's aggregate. */
  async customerRateDriver(
    customerId: string,
    bookingId: string,
    stars: number,
    comment?: string,
  ): Promise<RatingEntity> {
    const booking = await this.bookings.findOne({ where: { id: bookingId } });
    if (!booking || booking.customerId !== customerId) {
      throw new AppException(ErrorCode.BOOKING_NOT_FOUND, { message: 'Booking not found.' });
    }
    if (!this.ratable(booking.status) || !booking.assignedDriverId) {
      throw new AppException(ErrorCode.RATING_NOT_ALLOWED, {
        message: 'You can only rate a completed trip.',
      });
    }
    return this.record(
      bookingId,
      'customer',
      customerId,
      booking.assignedDriverId,
      stars,
      comment,
      true,
    );
  }

  /** Driver rates the customer of a delivered booking they served. */
  async driverRateCustomer(
    userId: string,
    bookingId: string,
    stars: number,
    comment?: string,
  ): Promise<RatingEntity> {
    const driver = await this.drivers.getByUserId(userId);
    const booking = await this.bookings.findOne({ where: { id: bookingId } });
    if (!booking || booking.assignedDriverId !== driver.id) {
      throw new AppException(ErrorCode.BOOKING_NOT_FOUND, { message: 'Booking not found.' });
    }
    if (!this.ratable(booking.status)) {
      throw new AppException(ErrorCode.RATING_NOT_ALLOWED, {
        message: 'You can only rate a completed trip.',
      });
    }
    return this.record(bookingId, 'driver', driver.id, booking.customerId, stars, comment, false);
  }

  private async record(
    bookingId: string,
    raterType: 'customer' | 'driver',
    raterId: string,
    rateeId: string,
    stars: number,
    comment: string | undefined,
    updatesDriverAggregate: boolean,
  ): Promise<RatingEntity> {
    const existing = await this.ratings.findOne({ where: { bookingId, raterType } });
    if (existing) {
      throw new AppException(ErrorCode.RATING_ALREADY_EXISTS, {
        message: 'You have already rated this trip.',
      });
    }

    return this.dataSource.transaction(async (manager) => {
      const ratingRepo = manager.getRepository(RatingEntity);
      const saved = await ratingRepo.save(
        ratingRepo.create({
          bookingId,
          raterType,
          raterId,
          rateeId,
          stars,
          comment: comment ?? null,
        }),
      );

      // Recompute the driver's aggregate from scratch under a row lock (exact, not drift-prone).
      if (updatesDriverAggregate) {
        const profileRepo = manager.getRepository(DriverProfileEntity);
        const driver = await profileRepo.findOne({
          where: { id: rateeId },
          lock: { mode: 'pessimistic_write' },
        });
        if (driver) {
          const rows = await ratingRepo.find({ where: { rateeId, raterType: 'customer' } });
          const count = rows.length;
          const avg = count > 0 ? rows.reduce((s, r) => s + r.stars, 0) / count : 0;
          driver.ratingCount = count;
          driver.ratingAvg = avg.toFixed(2);
          await profileRepo.save(driver);
        }
      }
      return saved;
    });
  }

  listForBooking(bookingId: string): Promise<RatingEntity[]> {
    return this.ratings.find({ where: { bookingId } });
  }
}
