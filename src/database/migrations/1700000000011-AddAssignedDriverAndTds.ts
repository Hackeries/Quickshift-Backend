import { MigrationInterface, QueryRunner, TableIndex } from 'typeorm';

/**
 * Milestone 8 (part 1) — add bookings.assigned_driver_id (set on dispatch acceptance) and
 * company_settings.tds_rate_pct (statutory TDS rate withheld from settlements, default 0).
 */
export class AddAssignedDriverAndTds1700000000011 implements MigrationInterface {
  name = 'AddAssignedDriverAndTds1700000000011';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE bookings ADD COLUMN assigned_driver_id uuid`);
    await queryRunner.createIndex(
      'bookings',
      new TableIndex({ name: 'ix_bookings_assigned_driver', columnNames: ['assigned_driver_id'] }),
    );
    await queryRunner.query(
      `ALTER TABLE company_settings ADD COLUMN tds_rate_pct numeric(5,2) NOT NULL DEFAULT 0`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE company_settings DROP COLUMN IF EXISTS tds_rate_pct`);
    await queryRunner.query(`DROP INDEX IF EXISTS ix_bookings_assigned_driver`);
    await queryRunner.query(`ALTER TABLE bookings DROP COLUMN IF EXISTS assigned_driver_id`);
  }
}
