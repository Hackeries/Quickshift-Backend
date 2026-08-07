import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../common/database/base.entity';
import { SettlementStatus } from '../settlement.enums';

/**
 * One settlement per delivered booking (unique booking_id enforces idempotency). All amounts
 * are integer paise, derived ONLY from the booking's frozen fare snapshot — settlement never
 * re-prices. tds_rate_pct records the rate applied at settlement time for auditability.
 */
@Entity({ name: 'settlements' })
export class SettlementEntity extends BaseEntity {
  @Index('uq_settlements_booking', { unique: true })
  @Column({ name: 'booking_id', type: 'uuid' })
  bookingId!: string;

  @Index('ix_settlements_driver')
  @Column({ name: 'driver_id', type: 'uuid' })
  driverId!: string;

  @Column({ name: 'gross_earning_paise', type: 'bigint' })
  grossEarningPaise!: string;

  @Column({ name: 'commission_paise', type: 'bigint' })
  commissionPaise!: string;

  @Column({ name: 'tds_paise', type: 'bigint' })
  tdsPaise!: string;

  @Column({ name: 'net_earning_paise', type: 'bigint' })
  netEarningPaise!: string;

  @Column({ name: 'tds_rate_pct', type: 'numeric', precision: 5, scale: 2 })
  tdsRatePct!: string;

  @Column({ type: 'varchar', length: 16, default: SettlementStatus.SETTLED })
  status!: SettlementStatus;

  @Column({ name: 'settled_at', type: 'timestamptz', default: () => 'now()' })
  settledAt!: Date;
}
