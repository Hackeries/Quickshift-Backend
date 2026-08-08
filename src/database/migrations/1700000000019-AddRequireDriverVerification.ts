import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Fix: the CompanySettingsEntity declares `require_driver_verification`, but no earlier migration
 * ever created the column, causing a 500 on any read/write of company settings. This adds it
 * (idempotently). Default true = secure-by-default (drivers must be KYC-verified to be dispatched).
 */
export class AddRequireDriverVerification1700000000019 implements MigrationInterface {
  name = 'AddRequireDriverVerification1700000000019';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS require_driver_verification boolean NOT NULL DEFAULT true`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE company_settings DROP COLUMN IF EXISTS require_driver_verification`,
    );
  }
}
