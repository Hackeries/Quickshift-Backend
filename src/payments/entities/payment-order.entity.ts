import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../common/database/base.entity';
import { PaymentOrderStatus } from '../payments.enums';

/**
 * A payment order for a booking. Amounts in integer paise. One active order per booking. The
 * gateway_order_id / gateway_payment_id map to the provider (Razorpay/Cashfree) records; the
 * gateway itself is a seam so the provider is a swap, not a rewrite.
 */
@Entity({ name: 'payment_orders' })
export class PaymentOrderEntity extends BaseEntity {
  @Index('uq_payment_orders_booking', { unique: true })
  @Column({ name: 'booking_id', type: 'uuid' })
  bookingId!: string;

  @Column({ name: 'customer_id', type: 'uuid' })
  customerId!: string;

  @Column({ name: 'amount_paise', type: 'bigint' })
  amountPaise!: string;

  @Column({ name: 'amount_refunded_paise', type: 'bigint', default: 0 })
  amountRefundedPaise!: string;

  @Column({ type: 'varchar', length: 3, default: 'INR' })
  currency!: string;

  @Column({ type: 'varchar', length: 24, default: PaymentOrderStatus.CREATED })
  status!: PaymentOrderStatus;

  @Index('uq_payment_orders_gateway_order', { unique: true })
  @Column({ name: 'gateway_order_id', type: 'varchar', length: 128 })
  gatewayOrderId!: string;

  @Column({ name: 'gateway_payment_id', type: 'varchar', length: 128, nullable: true })
  gatewayPaymentId!: string | null;

  @Column({ name: 'captured_at', type: 'timestamptz', nullable: true })
  capturedAt!: Date | null;
}
