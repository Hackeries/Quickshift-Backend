import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../common/database/base.entity';
import { CouponType } from '../pricing.enums';

/** A discount coupon (§4.1). Applied to the service subtotal, capped, with validity. */
@Entity({ name: 'coupons' })
export class CouponEntity extends BaseEntity {
  @Index('uq_coupons_code', { unique: true })
  @Column({ type: 'varchar', length: 64 })
  code!: string;

  @Column({ type: 'varchar', length: 16 })
  type!: CouponType;

  /** Flat: rupees off. Percent: percentage (0–100). */
  @Column({ type: 'numeric', precision: 12, scale: 2 })
  value!: string;

  /** Cap on discount for percent coupons (null = uncapped). */
  @Column({ name: 'max_discount', type: 'numeric', precision: 12, scale: 2, nullable: true })
  maxDiscount!: string | null;

  /** Minimum service subtotal for the coupon to apply. */
  @Column({ name: 'min_fare', type: 'numeric', precision: 12, scale: 2, default: 0 })
  minFare!: string;

  @Column({ name: 'valid_from', type: 'timestamptz', nullable: true })
  validFrom!: Date | null;

  @Column({ name: 'valid_to', type: 'timestamptz', nullable: true })
  validTo!: Date | null;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive!: boolean;
}
