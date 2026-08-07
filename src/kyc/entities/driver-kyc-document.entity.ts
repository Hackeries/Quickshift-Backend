import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../common/database/base.entity';
import { KycDocumentStatus } from '../kyc.enums';

/**
 * A KYC document a driver has submitted, of a type defined in kyc_document_types. Expiry-driven
 * suspension (§5, audit H3) reads the type's suspend_on_expiry flag — never a hardcoded set.
 * One active row per (driver, document_type_code); resubmission replaces it.
 */
@Entity({ name: 'driver_kyc_documents' })
@Index('uq_driver_kyc_driver_type', ['driverId', 'documentTypeCode'], { unique: true })
export class DriverKycDocumentEntity extends BaseEntity {
  @Index('ix_driver_kyc_driver', ['driverId'])
  @Column({ name: 'driver_id', type: 'uuid' })
  driverId!: string;

  @Column({ name: 'document_type_code', type: 'varchar', length: 64 })
  documentTypeCode!: string;

  @Column({ name: 'document_number', type: 'varchar', length: 128, nullable: true })
  documentNumber!: string | null;

  @Column({ name: 'doc_key', type: 'varchar', length: 512, nullable: true })
  docKey!: string | null;

  @Column({ name: 'issued_at', type: 'timestamptz', nullable: true })
  issuedAt!: Date | null;

  @Index('ix_driver_kyc_expiry', ['expiresAt'])
  @Column({ name: 'expires_at', type: 'timestamptz', nullable: true })
  expiresAt!: Date | null;

  @Column({ type: 'varchar', length: 16, default: KycDocumentStatus.PENDING })
  status!: KycDocumentStatus;

  @Column({ name: 'reviewer_id', type: 'uuid', nullable: true })
  reviewerId!: string | null;

  @Column({ name: 'review_notes', type: 'text', nullable: true })
  reviewNotes!: string | null;

  @Column({ name: 'verified_at', type: 'timestamptz', nullable: true })
  verifiedAt!: Date | null;
}
