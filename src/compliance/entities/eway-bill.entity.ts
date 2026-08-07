import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../common/database/base.entity';
import { EwayBillSource, EwayBillStatus } from '../compliance.enums';

/**
 * E-way bill record for a booking (§7.3). Requirement is assessed against the DECLARED GOODS
 * VALUE (audit H2), never the fare. The platform records the requirement + number; actual
 * NIC/GSP generation is an integration seam. One row per booking.
 */
@Entity({ name: 'eway_bills' })
export class EwayBillEntity extends BaseEntity {
  @Index('uq_eway_bills_booking', { unique: true })
  @Column({ name: 'booking_id', type: 'uuid' })
  bookingId!: string;

  @Column({ type: 'varchar', length: 16, default: EwayBillStatus.NOT_REQUIRED })
  status!: EwayBillStatus;

  @Column({ name: 'is_interstate', type: 'boolean', default: false })
  isInterstate!: boolean;

  @Column({ name: 'goods_value', type: 'numeric', precision: 14, scale: 2, default: 0 })
  goodsValue!: string;

  @Column({ name: 'threshold_applied', type: 'numeric', precision: 14, scale: 2, default: 0 })
  thresholdApplied!: string;

  @Column({ name: 'ewb_number', type: 'varchar', length: 32, nullable: true })
  ewbNumber!: string | null;

  @Column({ name: 'source', type: 'varchar', length: 24, nullable: true })
  source!: EwayBillSource | null;

  @Column({ name: 'valid_until', type: 'timestamptz', nullable: true })
  validUntil!: Date | null;
}
