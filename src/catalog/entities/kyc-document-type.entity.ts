import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../common/database/base.entity';
import { KycAppliesTo } from '../catalog.enums';

/**
 * KYC document catalog (§5). The expiry job (M13) is driven off suspend_on_expiry here —
 * never a hardcoded doc-type set (audit H3). This is why FC and the goods-carriage permit
 * will actually auto-suspend this time.
 */
@Entity({ name: 'kyc_document_types' })
export class KycDocumentTypeEntity extends BaseEntity {
  @Index('uq_kyc_document_types_code', { unique: true })
  @Column({ type: 'varchar', length: 64 })
  code!: string;

  @Column({ type: 'varchar', length: 128 })
  name!: string;

  @Column({ name: 'applies_to', type: 'varchar', length: 16 })
  appliesTo!: KycAppliesTo;

  @Column({ name: 'is_mandatory', type: 'boolean', default: true })
  isMandatory!: boolean;

  @Column({ name: 'requires_expiry', type: 'boolean', default: false })
  requiresExpiry!: boolean;

  /** On lapse, suspend the driver/vehicle from dispatch (Insurance, PUC, FC, permit). */
  @Column({ name: 'suspend_on_expiry', type: 'boolean', default: false })
  suspendOnExpiry!: boolean;

  @Column({ name: 'sort_order', type: 'int', default: 0 })
  sortOrder!: number;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive!: boolean;
}
