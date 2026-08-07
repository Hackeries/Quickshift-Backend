import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../common/database/base.entity';
import { ClaimStatus, ClaimType } from '../claims.enums';

/**
 * A damage/loss claim against a booking (§4.4). The claimed amount is capped at the declared
 * goods value captured at booking (audit H2 pays off here). Full lifecycle: filed →
 * under_review → approved/rejected → resolved, admin-reviewed and audited. Amounts in paise.
 */
@Entity({ name: 'claims' })
export class ClaimEntity extends BaseEntity {
  @Index('ix_claims_booking', ['bookingId'])
  @Column({ name: 'booking_id', type: 'uuid' })
  bookingId!: string;

  @Index('ix_claims_customer', ['customerId'])
  @Column({ name: 'customer_id', type: 'uuid' })
  customerId!: string;

  @Column({ name: 'claim_type', type: 'varchar', length: 16 })
  claimType!: ClaimType;

  @Column({ name: 'claimed_amount_paise', type: 'bigint' })
  claimedAmountPaise!: string;

  @Column({ type: 'text' })
  description!: string;

  @Column({ name: 'photo_keys', type: 'text', array: true, default: '{}' })
  photoKeys!: string[];

  @Column({ type: 'varchar', length: 16, default: ClaimStatus.FILED })
  status!: ClaimStatus;

  @Column({ name: 'resolved_amount_paise', type: 'bigint', nullable: true })
  resolvedAmountPaise!: string | null;

  /** Whether the resolution charged the driver's wallet (driver-at-fault). */
  @Column({ name: 'charged_to_driver', type: 'boolean', default: false })
  chargedToDriver!: boolean;

  @Column({ name: 'reviewer_id', type: 'uuid', nullable: true })
  reviewerId!: string | null;

  @Column({ name: 'review_notes', type: 'text', nullable: true })
  reviewNotes!: string | null;

  @Column({ name: 'resolved_at', type: 'timestamptz', nullable: true })
  resolvedAt!: Date | null;
}
