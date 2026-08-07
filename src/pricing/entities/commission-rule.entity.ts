import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../common/database/base.entity';

/**
 * Commission percentage per category (§4.5). Configurable, never hardcoded. Applied to the
 * service subtotal only (excludes pass-through + GST). Keyed by category code for MVP;
 * city/date-range dimensions can be added later without breaking this.
 */
@Entity({ name: 'commission_rules' })
export class CommissionRuleEntity extends BaseEntity {
  @Index('uq_commission_rules_category', { unique: true })
  @Column({ name: 'category_code', type: 'varchar', length: 64 })
  categoryCode!: string;

  @Column({ name: 'commission_pct', type: 'numeric', precision: 5, scale: 2, default: 0 })
  commissionPct!: string;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive!: boolean;
}
