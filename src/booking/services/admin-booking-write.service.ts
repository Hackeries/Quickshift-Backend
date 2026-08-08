import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Repository } from 'typeorm';
import { AppException } from '../../common/errors/app-exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { AuditService } from '../../audit/audit.service';
import { CompanySettingsService } from '../../catalog/services/company-settings.service';
import { DriverProfileEntity } from '../../dispatch/entities/driver-profile.entity';
import { PaymentService } from '../../payments/services/payment.service';
import { BookingEntity } from '../entities/booking.entity';
import { BookingStatus } from '../booking.enums';
import { BookingTransitionService, TransitionActor } from './booking-transition.service';
import { CancellationPolicyService } from './cancellation-policy.service';
import { AdminBookingReadService } from './admin-booking-read.service';
import {
  AdminAssignBookingDto,
  AdminCancelBookingDto,
  AdminRefundBookingDto,
} from '../dto/admin-booking-actions.dto';

/**
 * Admin booking write actions (Increment A): force-assign, cancel-with-reason, refund. Thin
 * orchestration over the existing transition/cancellation/payment services — no business logic is
 * duplicated. Every action is audited and returns the same detail projection as GET
 * /admin/bookings/:id so the web refreshes in place.
 */
@Injectable()
export class AdminBookingWriteService {
  constructor(
    @InjectRepository(BookingEntity) private readonly bookings: Repository<BookingEntity>,
    @InjectRepository(DriverProfileEntity)
    private readonly drivers: Repository<DriverProfileEntity>,
    private readonly transitions: BookingTransitionService,
    private readonly cancellationPolicy: CancellationPolicyService,
    private readonly payments: PaymentService,
    private readonly companySettings: CompanySettingsService,
    private readonly read: AdminBookingReadService,
    private readonly audit: AuditService,
    private readonly events: EventEmitter2,
  ) {}

  private async getOrThrow(id: string): Promise<BookingEntity> {
    const b = await this.bookings.findOne({ where: { id } });
    if (!b) throw new AppException(ErrorCode.BOOKING_NOT_FOUND, { message: 'Booking not found.' });
    return b;
  }

  private adminActor(adminId: string): TransitionActor {
    return { type: 'admin', id: adminId };
  }

  /** Force-assign a specific driver (e.g. after NO_DRIVER_FOUND). Pre-dispatch states only. */
  async assign(adminId: string, bookingId: string, dto: AdminAssignBookingDto) {
    const booking = await this.getOrThrow(bookingId);
    if (![BookingStatus.CREATED, BookingStatus.ASSIGNED].includes(booking.status)) {
      throw new AppException(ErrorCode.INVALID_BOOKING_STATE, {
        message: `Cannot assign a booking in "${booking.status}".`,
        details: { status: booking.status },
      });
    }

    const driver = await this.drivers.findOne({ where: { id: dto.driverId } });
    if (!driver)
      throw new AppException(ErrorCode.DRIVER_NOT_FOUND, { message: 'Driver not found.' });

    // HARD checks — never overridable by force.
    const settings = await this.companySettings.get();
    if (settings.requireDriverVerification && (!driver.isVerified || driver.isSuspended)) {
      throw new AppException(ErrorCode.DRIVER_NOT_VERIFIED, {
        message: 'Driver is not KYC-verified or is suspended.',
      });
    }
    if (
      driver.vehicleTypeCode &&
      booking.vehicleTypeCode &&
      driver.vehicleTypeCode !== booking.vehicleTypeCode
    ) {
      throw new AppException(ErrorCode.VEHICLE_INCOMPATIBLE, {
        message: `Driver operates "${driver.vehicleTypeCode}" but the booking needs "${booking.vehicleTypeCode}".`,
      });
    }

    // SOFT check — offline driver — overridable with force.
    if (driver.availability !== 'available' && !dto.force) {
      throw new AppException(ErrorCode.DRIVER_UNAVAILABLE, {
        message: 'Driver is offline. Retry with force=true to assign anyway.',
      });
    }

    const target =
      booking.status === BookingStatus.CREATED ? BookingStatus.ASSIGNED : BookingStatus.ASSIGNED;
    // If already assigned, we re-point the driver without a status change; otherwise transition.
    if (booking.status === BookingStatus.CREATED) {
      await this.transitions.transition(bookingId, target, this.adminActor(adminId), {
        reason: dto.reason ?? 'Admin manual assignment',
        patch: { assignedDriverId: dto.driverId },
      });
    } else {
      booking.assignedDriverId = dto.driverId;
      await this.bookings.save(booking);
    }

    await this.audit.log({
      action: 'admin.booking.assign',
      entityType: 'booking',
      entityId: bookingId,
      after: { driverId: dto.driverId, force: !!dto.force },
    });
    return this.read.detail(bookingId);
  }

  /** Cancel with reason. Admins may cancel through in_transit (operational exception). */
  async cancel(adminId: string, bookingId: string, dto: AdminCancelBookingDto) {
    const booking = await this.getOrThrow(bookingId);
    const terminal: BookingStatus[] = [
      BookingStatus.DELIVERED,
      BookingStatus.SETTLED,
      BookingStatus.CANCELLED,
    ];
    if (terminal.includes(booking.status)) {
      throw new AppException(ErrorCode.INVALID_BOOKING_STATE, {
        message: `Cannot cancel a booking in "${booking.status}".`,
        details: { status: booking.status },
      });
    }

    // Fee: explicit override, or waive, or the configured ladder.
    let fee = 0;
    if (dto.waiveFee) fee = 0;
    else if (dto.cancellationFee != null) fee = dto.cancellationFee;
    else fee = (await this.cancellationPolicy.quote(booking)).fee;

    await this.transitions.transition(
      bookingId,
      BookingStatus.CANCELLED,
      this.adminActor(adminId),
      {
        reason: dto.reason,
        metadata: { cancellationFee: fee, waived: !!dto.waiveFee, adminCancel: true },
      },
    );

    // Refund policy for a paid booking.
    const refundPolicy = dto.refund ?? 'auto';
    let refundResult: { refunded: boolean; amount?: number } = { refunded: false };
    if (booking.paymentStatus === 'paid' && refundPolicy !== 'none') {
      try {
        const order = await this.payments.getForBooking(bookingId);
        if (order) {
          const paidRupees = Number(order.amountPaise) / 100;
          const refundAmount = refundPolicy === 'full' ? paidRupees : Math.max(0, paidRupees - fee);
          if (refundAmount > 0) {
            await this.payments.refundForBooking(
              bookingId,
              refundAmount,
              `Admin cancel: ${dto.reason}`,
            );
            refundResult = { refunded: true, amount: refundAmount };
          }
        }
      } catch {
        throw new AppException(ErrorCode.REFUND_FAILED, {
          message: 'Cancellation succeeded but the refund failed; retry the refund separately.',
        });
      }
    }

    await this.audit.log({
      action: 'admin.booking.cancel',
      entityType: 'booking',
      entityId: bookingId,
      after: { fee, refund: refundResult },
    });
    return this.read.detail(bookingId);
  }

  /** Standalone refund (goodwill/overcharge), independent of cancellation. */
  async refund(adminId: string, bookingId: string, dto: AdminRefundBookingDto) {
    await this.getOrThrow(bookingId);
    const order = await this.payments.getForBooking(bookingId);
    if (!order || order.status === 'created' || order.status === 'failed') {
      throw new AppException(ErrorCode.NO_CAPTURED_PAYMENT, {
        message: 'No captured payment to refund for this booking.',
      });
    }
    const capturedRupees = Number(order.amountPaise) / 100;
    const alreadyRupees = Number(order.amountRefundedPaise) / 100;
    if (dto.amount > capturedRupees - alreadyRupees + 1e-6) {
      throw new AppException(ErrorCode.REFUND_EXCEEDS_PAID, {
        message: 'Refund exceeds the remaining captured amount.',
        details: {
          captured: capturedRupees,
          alreadyRefunded: alreadyRupees,
          requested: dto.amount,
        },
      });
    }

    try {
      // 'wallet' vs 'source' is a gateway routing detail; the refund path records the intent.
      await this.payments.refundForBooking(
        bookingId,
        dto.amount,
        `Admin refund (${dto.method ?? 'source'}): ${dto.reason}`,
      );
    } catch {
      throw new AppException(ErrorCode.REFUND_FAILED, {
        message: 'The refund could not be processed.',
      });
    }

    await this.audit.log({
      action: 'admin.booking.refund',
      entityType: 'booking',
      entityId: bookingId,
      after: { amount: dto.amount, method: dto.method ?? 'source' },
    });
    return this.read.detail(bookingId);
  }
}
