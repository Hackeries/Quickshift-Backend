import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../common/database/base.entity';
import { PayoutStatus } from '../settlement.enums';

/**
 * A payout request debiting the driver's wallet. Records the payout intent + status; actual
 * bank/UPI disbursement is a gateway integration wired later. The wallet debit is real and
 * ledgered here so balances stay correct.
 */
@Entity({ name: 'payouts' })
export class PayoutEntity extends BaseEntity {
  @Index('ix_payouts_driver')
  @Column({ name: 'driver_id', type: 'uuid' })
  driverId!: string;

  @Column({ name: 'amount_paise', type: 'bigint' })
  amountPaise!: string;

  @Column({ type: 'varchar', length: 16, default: PayoutStatus.PENDING })
  status!: PayoutStatus;

  @Column({ name: 'reference', type: 'varchar', length: 64, nullable: true })
  reference!: string | null;

  @Column({ name: 'requested_by', type: 'uuid', nullable: true })
  requestedBy!: string | null;

  @Column({ name: 'processed_at', type: 'timestamptz', nullable: true })
  processedAt!: Date | null;

  @Column({ name: 'failure_reason', type: 'text', nullable: true })
  failureReason!: string | null;
}
