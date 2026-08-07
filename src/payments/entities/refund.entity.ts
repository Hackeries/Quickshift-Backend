import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../common/database/base.entity';
import { RefundStatus } from '../payments.enums';

/** A refund against a payment order (e.g. from a cancellation). Amounts in paise. */
@Entity({ name: 'refunds' })
export class RefundEntity extends BaseEntity {
  @Index('ix_refunds_order', ['paymentOrderId'])
  @Column({ name: 'payment_order_id', type: 'uuid' })
  paymentOrderId!: string;

  @Column({ name: 'booking_id', type: 'uuid' })
  bookingId!: string;

  @Column({ name: 'amount_paise', type: 'bigint' })
  amountPaise!: string;

  @Column({ type: 'varchar', length: 16, default: RefundStatus.PENDING })
  status!: RefundStatus;

  @Column({ name: 'gateway_refund_id', type: 'varchar', length: 128, nullable: true })
  gatewayRefundId!: string | null;

  @Column({ type: 'text', nullable: true })
  reason!: string | null;
}
