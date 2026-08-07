import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../common/database/base.entity';

/**
 * Company legal settings for invoicing (§7.2). Enforced single-row via a unique guard
 * column so there is exactly one canonical settings record.
 */
@Entity({ name: 'company_settings' })
export class CompanySettingsEntity extends BaseEntity {
  @Index('uq_company_settings_singleton', { unique: true })
  @Column({ name: 'singleton_guard', type: 'boolean', default: true })
  singletonGuard!: boolean;

  @Column({ name: 'legal_name', type: 'varchar', length: 256, nullable: true })
  legalName!: string | null;

  @Column({ type: 'text', nullable: true })
  address!: string | null;

  @Column({ type: 'varchar', length: 32, nullable: true })
  gstin!: string | null;

  @Column({ type: 'varchar', length: 16, nullable: true })
  pan!: string | null;

  @Column({ type: 'varchar', length: 32, nullable: true })
  cin!: string | null;

  @Column({ name: 'invoice_prefix', type: 'varchar', length: 16, nullable: true })
  invoicePrefix!: string | null;

  @Column({ name: 'support_phone', type: 'varchar', length: 20, nullable: true })
  supportPhone!: string | null;

  @Column({ name: 'support_email', type: 'varchar', length: 128, nullable: true })
  supportEmail!: string | null;

  /**
   * Statutory TDS rate (%) withheld from driver settlements. Defaults to 0 (disabled) — set
   * this to your confirmed TDS rate/section; the platform never assumes a statutory number.
   */
  @Column({ name: 'tds_rate_pct', type: 'numeric', precision: 5, scale: 2, default: 0 })
  tdsRatePct!: string;
}
