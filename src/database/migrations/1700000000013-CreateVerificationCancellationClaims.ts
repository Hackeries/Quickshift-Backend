import { MigrationInterface, QueryRunner, Table, TableIndex } from 'typeorm';

/**
 * Milestone 9 — verification, cancellation & claims.
 *   - company_settings: OTP + cancellation-policy config (all defaults keep behaviour free /
 *     pickup-OTP on, matching the built defaults).
 *   - booking_otps: pickup/drop verification codes (one active per booking+purpose).
 *   - claims: damage/loss claims with full lifecycle, amounts in paise.
 */
export class CreateVerificationCancellationClaims1700000000013 implements MigrationInterface {
  name = 'CreateVerificationCancellationClaims1700000000013';

  private timestamps() {
    return [
      { name: 'created_at', type: 'timestamptz', default: 'now()' },
      { name: 'updated_at', type: 'timestamptz', default: 'now()' },
      { name: 'deleted_at', type: 'timestamptz', isNullable: true },
    ];
  }

  public async up(queryRunner: QueryRunner): Promise<void> {
    // --- company_settings config ---
    await queryRunner.query(
      `ALTER TABLE company_settings ADD COLUMN pickup_otp_required boolean NOT NULL DEFAULT true`,
    );
    await queryRunner.query(
      `ALTER TABLE company_settings ADD COLUMN otp_max_attempts int NOT NULL DEFAULT 5`,
    );
    await queryRunner.query(
      `ALTER TABLE company_settings ADD COLUMN cancellation_free_window_seconds int NOT NULL DEFAULT 0`,
    );
    await queryRunner.query(
      `ALTER TABLE company_settings ADD COLUMN cancel_assigned_fee numeric(12,2) NOT NULL DEFAULT 0`,
    );
    await queryRunner.query(
      `ALTER TABLE company_settings ADD COLUMN cancel_assigned_fee_pct numeric(5,2) NOT NULL DEFAULT 0`,
    );
    await queryRunner.query(
      `ALTER TABLE company_settings ADD COLUMN cancel_dispatched_fee numeric(12,2) NOT NULL DEFAULT 0`,
    );
    await queryRunner.query(
      `ALTER TABLE company_settings ADD COLUMN cancel_dispatched_fee_pct numeric(5,2) NOT NULL DEFAULT 0`,
    );

    // --- booking_otps ---
    await queryRunner.createTable(
      new Table({
        name: 'booking_otps',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
          { name: 'booking_id', type: 'uuid', isNullable: false },
          { name: 'purpose', type: 'varchar', length: '8', isNullable: false },
          { name: 'code', type: 'varchar', length: '8', isNullable: false },
          { name: 'attempts', type: 'int', default: 0 },
          { name: 'max_attempts', type: 'int', default: 5 },
          { name: 'verified_at', type: 'timestamptz', isNullable: true },
          ...this.timestamps(),
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'booking_otps',
      new TableIndex({
        name: 'uq_booking_otps_booking_purpose',
        columnNames: ['booking_id', 'purpose'],
        isUnique: true,
      }),
    );

    // --- claims ---
    await queryRunner.createTable(
      new Table({
        name: 'claims',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
          { name: 'booking_id', type: 'uuid', isNullable: false },
          { name: 'customer_id', type: 'uuid', isNullable: false },
          { name: 'claim_type', type: 'varchar', length: '16', isNullable: false },
          { name: 'claimed_amount_paise', type: 'bigint', isNullable: false },
          { name: 'description', type: 'text', isNullable: false },
          { name: 'photo_keys', type: 'text', isArray: true, default: `'{}'` },
          { name: 'status', type: 'varchar', length: '16', default: `'filed'` },
          { name: 'resolved_amount_paise', type: 'bigint', isNullable: true },
          { name: 'charged_to_driver', type: 'boolean', default: false },
          { name: 'reviewer_id', type: 'uuid', isNullable: true },
          { name: 'review_notes', type: 'text', isNullable: true },
          { name: 'resolved_at', type: 'timestamptz', isNullable: true },
          ...this.timestamps(),
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'claims',
      new TableIndex({ name: 'ix_claims_booking', columnNames: ['booking_id'] }),
    );
    await queryRunner.createIndex(
      'claims',
      new TableIndex({ name: 'ix_claims_customer', columnNames: ['customer_id'] }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('claims', true);
    await queryRunner.dropTable('booking_otps', true);
    for (const col of [
      'pickup_otp_required',
      'otp_max_attempts',
      'cancellation_free_window_seconds',
      'cancel_assigned_fee',
      'cancel_assigned_fee_pct',
      'cancel_dispatched_fee',
      'cancel_dispatched_fee_pct',
    ]) {
      await queryRunner.query(`ALTER TABLE company_settings DROP COLUMN IF EXISTS ${col}`);
    }
  }
}
