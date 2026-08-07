import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AppException } from '../../common/errors/app-exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { BookingEntity } from '../../booking/entities/booking.entity';
import { BookingStatus, OtpPurpose } from '../../booking/booking.enums';
import { BookingTransitionService } from '../../booking/services/booking-transition.service';
import { BookingOtpService } from '../../booking/services/booking-otp.service';
import { ComplianceService } from '../../compliance/services/compliance.service';
import { DriverService } from './driver.service';

/**
 * Driver-side trip progress. Each transition is scoped to the ASSIGNED driver — a driver can
 * only advance their own booking — and goes through the M6 state machine, so illegal jumps are
 * impossible and every step is audited in history. Pickup and delivery require OTP
 * verification (drop always; pickup when configured). Dispatch is gated on compliance
 * (mining permit + e-way bill) so goods never move without the required documents.
 */
@Injectable()
export class DriverBookingService {
  constructor(
    @InjectRepository(BookingEntity) private readonly bookings: Repository<BookingEntity>,
    private readonly drivers: DriverService,
    private readonly transitions: BookingTransitionService,
    private readonly otps: BookingOtpService,
    private readonly compliance: ComplianceService,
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

  /** Dispatch (assigned → dispatched). Gated on compliance — permit + e-way must be present. */
  async dispatch(userId: string, bookingId: string) {
    const { booking } = await this.assertAssigned(userId, bookingId);
    await this.compliance.assertDispatchAllowed(booking);
    return this.advance(userId, bookingId, BookingStatus.DISPATCHED, [BookingStatus.ASSIGNED]);
  }

  /** Pickup (dispatched → in_transit). Verifies the pickup OTP when pickup OTP is required. */
  async pickup(userId: string, bookingId: string, otp?: string) {
    await this.assertAssigned(userId, bookingId);
    if (await this.otps.isPickupRequired()) {
      if (!otp) {
        throw new AppException(ErrorCode.PICKUP_OTP_INVALID, {
          message: 'Pickup OTP is required.',
        });
      }
      await this.otps.verify(bookingId, OtpPurpose.PICKUP, otp);
    }
    return this.advance(userId, bookingId, BookingStatus.IN_TRANSIT, [BookingStatus.DISPATCHED]);
  }

  /** Delivery (in_transit → delivered). Always verifies the drop OTP (proof of delivery). */
  async deliver(userId: string, bookingId: string, otp?: string) {
    await this.assertAssigned(userId, bookingId);
    if (!otp) {
      throw new AppException(ErrorCode.DROP_OTP_INVALID, { message: 'Delivery OTP is required.' });
    }
    await this.otps.verify(bookingId, OtpPurpose.DROP, otp);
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
