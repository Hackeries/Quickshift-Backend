import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AppException } from '../../common/errors/app-exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { AuditService } from '../../audit/audit.service';
import { BookingEntity } from '../../booking/entities/booking.entity';
import { toPaise } from '../../settlement/services/settlement-calculator.service';
import { PaymentOrderEntity } from '../entities/payment-order.entity';
import { RefundEntity } from '../entities/refund.entity';
import { BookingPaymentStatus, PaymentOrderStatus, RefundStatus } from '../payments.enums';
import { PaymentGatewayProvider } from './payment-gateway.provider';

@Injectable()
export class PaymentService {
  private readonly logger = new Logger(PaymentService.name);

  constructor(
    @InjectRepository(PaymentOrderEntity) private readonly orders: Repository<PaymentOrderEntity>,
    @InjectRepository(RefundEntity) private readonly refunds: Repository<RefundEntity>,
    @InjectRepository(BookingEntity) private readonly bookings: Repository<BookingEntity>,
    private readonly dataSource: DataSource,
    private readonly gateway: PaymentGatewayProvider,
    private readonly audit: AuditService,
  ) {}

  /**
   * Create (or return the existing) payment order for a booking. Idempotent per booking: the
   * customer app calls this to get the gateway order id, then completes payment client-side.
   */
  async createOrderForBooking(customerId: string, bookingId: string): Promise<PaymentOrderEntity> {
    const booking = await this.bookings.findOne({ where: { id: bookingId } });
    if (!booking || booking.customerId !== customerId) {
      throw new AppException(ErrorCode.BOOKING_NOT_FOUND, { message: 'Booking not found.' });
    }
    const existing = await this.orders.findOne({ where: { bookingId } });
    if (existing) return existing;

    const amountPaise = toPaise(Number(booking.customerPayable));
    const gwOrder = await this.gateway.createOrder(amountPaise, 'INR', booking.bookingCode);
    return this.orders.save(
      this.orders.create({
        bookingId,
        customerId,
        amountPaise: String(amountPaise),
        currency: 'INR',
        status: PaymentOrderStatus.CREATED,
        gatewayOrderId: gwOrder.gatewayOrderId,
      }),
    );
  }

  getForBooking(bookingId: string): Promise<PaymentOrderEntity | null> {
    return this.orders.findOne({ where: { bookingId } });
  }

  /**
   * Mark an order captured (called from the verified webhook). Idempotent: a repeated
   * capture for the same order is a no-op. Flips the booking's payment_status to paid.
   */
  async markCaptured(gatewayOrderId: string, gatewayPaymentId: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const orderRepo = manager.getRepository(PaymentOrderEntity);
      const order = await orderRepo.findOne({
        where: { gatewayOrderId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!order) {
        this.logger.warn(`Webhook capture for unknown order ${gatewayOrderId} — ignoring.`);
        return;
      }
      if (order.status === PaymentOrderStatus.CAPTURED) return; // idempotent

      order.status = PaymentOrderStatus.CAPTURED;
      order.gatewayPaymentId = gatewayPaymentId;
      order.capturedAt = new Date();
      await orderRepo.save(order);

      await manager
        .getRepository(BookingEntity)
        .update({ id: order.bookingId }, { paymentStatus: BookingPaymentStatus.PAID });
    });
    await this.audit.log({
      action: 'payment.captured',
      entityType: 'payment_order',
      entityId: gatewayOrderId,
    });
  }

  /**
   * Refund a booking's captured payment (e.g. on cancellation). Amount defaults to the full
   * remaining captured amount. Idempotent-ish: refunds beyond the captured amount are rejected.
   */
  async refundForBooking(
    bookingId: string,
    amountRupees?: number,
    reason?: string,
  ): Promise<RefundEntity> {
    return this.dataSource.transaction(async (manager) => {
      const orderRepo = manager.getRepository(PaymentOrderEntity);
      const order = await orderRepo.findOne({
        where: { bookingId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!order)
        throw new AppException(ErrorCode.PAYMENT_ORDER_NOT_FOUND, {
          message: 'No payment order for this booking.',
        });
      if (
        order.status !== PaymentOrderStatus.CAPTURED &&
        order.status !== PaymentOrderStatus.PARTIALLY_REFUNDED
      ) {
        throw new AppException(ErrorCode.REFUND_NOT_ALLOWED, {
          message: `Cannot refund an order in "${order.status}".`,
        });
      }

      const captured = Number(order.amountPaise);
      const alreadyRefunded = Number(order.amountRefundedPaise);
      const requested = amountRupees != null ? toPaise(amountRupees) : captured - alreadyRefunded;
      if (requested <= 0 || alreadyRefunded + requested > captured) {
        throw new AppException(ErrorCode.REFUND_NOT_ALLOWED, {
          message: 'Refund amount exceeds the captured amount.',
        });
      }

      const gw = await this.gateway.refund(order.gatewayPaymentId ?? '', requested);
      const refund = await manager.getRepository(RefundEntity).save(
        manager.getRepository(RefundEntity).create({
          paymentOrderId: order.id,
          bookingId,
          amountPaise: String(requested),
          status: RefundStatus.PROCESSED,
          gatewayRefundId: gw.gatewayRefundId,
          reason: reason ?? null,
        }),
      );

      const totalRefunded = alreadyRefunded + requested;
      order.amountRefundedPaise = String(totalRefunded);
      order.status =
        totalRefunded >= captured
          ? PaymentOrderStatus.REFUNDED
          : PaymentOrderStatus.PARTIALLY_REFUNDED;
      await orderRepo.save(order);

      if (totalRefunded >= captured) {
        await manager
          .getRepository(BookingEntity)
          .update({ id: bookingId }, { paymentStatus: BookingPaymentStatus.REFUNDED });
      }
      await this.audit.log({
        action: 'payment.refund',
        entityType: 'refund',
        entityId: refund.id,
        after: { bookingId, amountPaise: String(requested) },
      });
      return refund;
    });
  }
}
