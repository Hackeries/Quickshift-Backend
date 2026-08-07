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

  // --- Verification (M9). Drop OTP is always required; pickup is configurable. ---
  @Column({ name: 'pickup_otp_required', type: 'boolean', default: true })
  pickupOtpRequired!: boolean;

  @Column({ name: 'otp_max_attempts', type: 'int', default: 5 })
  otpMaxAttempts!: number;

  // --- Cancellation policy (M9). All fees default to 0 (free) — configure per business. ---
  @Column({ name: 'cancellation_free_window_seconds', type: 'int', default: 0 })
  cancellationFreeWindowSeconds!: number;

  @Column({ name: 'cancel_assigned_fee', type: 'numeric', precision: 12, scale: 2, default: 0 })
  cancelAssignedFee!: string;

  @Column({ name: 'cancel_assigned_fee_pct', type: 'numeric', precision: 5, scale: 2, default: 0 })
  cancelAssignedFeePct!: string;

  @Column({ name: 'cancel_dispatched_fee', type: 'numeric', precision: 12, scale: 2, default: 0 })
  cancelDispatchedFee!: string;

  @Column({
    name: 'cancel_dispatched_fee_pct',
    type: 'numeric',
    precision: 5,
    scale: 2,
    default: 0,
  })
  cancelDispatchedFeePct!: string;

  // --- Compliance (M10). E-way threshold defaults to the standard GST figure but is
  // configurable; the company's state code drives IGST vs CGST/SGST on invoices. ---
  @Column({ name: 'company_state_code', type: 'varchar', length: 64, nullable: true })
  companyStateCode!: string | null;

  @Column({ name: 'eway_threshold', type: 'numeric', precision: 14, scale: 2, default: 50000 })
  ewayThreshold!: string;

  @Column({ name: 'eway_validity_km_per_day', type: 'int', default: 200 })
  ewayValidityKmPerDay!: number;

  /**
   * Require drivers to be KYC-verified (and not suspended) before they receive dispatch offers.
   * Defaults to true — production should never dispatch to an unverified driver.
   */
  @Column({ name: 'require_driver_verification', type: 'boolean', default: true })
  requireDriverVerification!: boolean;
}
