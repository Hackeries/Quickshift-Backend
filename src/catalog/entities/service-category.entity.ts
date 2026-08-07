import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../common/database/base.entity';
import { PricingMode } from '../catalog.enums';

/** A top-level service category (§2). Filters which materials/vehicles appear next. */
@Entity({ name: 'service_categories' })
export class ServiceCategoryEntity extends BaseEntity {
  @Index('uq_service_categories_code', { unique: true })
  @Column({ type: 'varchar', length: 64 })
  code!: string;

  @Column({ type: 'varchar', length: 128 })
  name!: string;

  @Column({ type: 'text', nullable: true })
  description!: string | null;

  @Column({ name: 'pricing_mode', type: 'varchar', length: 16, default: PricingMode.INSTANT })
  pricingMode!: PricingMode;

  /** Display hint that bookings in this category may involve permit checks (§7.4). */
  @Column({ name: 'requires_permit_check', type: 'boolean', default: false })
  requiresPermitCheck!: boolean;

  @Column({ name: 'sort_order', type: 'int', default: 0 })
  sortOrder!: number;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive!: boolean;
}
