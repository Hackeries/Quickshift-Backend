import { MigrationInterface, QueryRunner, Table, TableIndex } from 'typeorm';

/**
 * Milestone 7 — driver profiles (with a PostGIS geography location + GiST index for the
 * nearest-driver query) and dispatch offers. The geography column is created via raw SQL
 * because TypeORM has no native geography type; PostGIS is already enabled (migration 0).
 */
export class CreateDispatchTables1700000000010 implements MigrationInterface {
  name = 'CreateDispatchTables1700000000010';

  private timestamps() {
    return [
      { name: 'created_at', type: 'timestamptz', default: 'now()' },
      { name: 'updated_at', type: 'timestamptz', default: 'now()' },
      { name: 'deleted_at', type: 'timestamptz', isNullable: true },
    ];
  }

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'driver_profiles',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
          { name: 'user_id', type: 'uuid', isNullable: false },
          { name: 'display_name', type: 'varchar', length: '128', isNullable: true },
          { name: 'vehicle_type_code', type: 'varchar', length: '64', isNullable: true },
          { name: 'availability', type: 'varchar', length: '16', default: `'offline'` },
          { name: 'is_verified', type: 'boolean', default: false },
          { name: 'last_location_at', type: 'timestamptz', isNullable: true },
          ...this.timestamps(),
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'driver_profiles',
      new TableIndex({ name: 'uq_driver_profiles_user', columnNames: ['user_id'], isUnique: true }),
    );
    // PostGIS geography column + GiST spatial index (raw — no TypeORM geography type).
    await queryRunner.query(
      `ALTER TABLE driver_profiles ADD COLUMN last_location geography(Point, 4326)`,
    );
    await queryRunner.query(
      `CREATE INDEX ix_driver_profiles_location ON driver_profiles USING GIST (last_location)`,
    );
    await queryRunner.query(
      `CREATE INDEX ix_driver_profiles_dispatch ON driver_profiles (availability, vehicle_type_code)`,
    );

    await queryRunner.createTable(
      new Table({
        name: 'dispatch_offers',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
          { name: 'booking_id', type: 'uuid', isNullable: false },
          { name: 'driver_id', type: 'uuid', isNullable: false },
          { name: 'attempt', type: 'int', isNullable: false },
          { name: 'status', type: 'varchar', length: '16', default: `'offered'` },
          { name: 'distance_meters', type: 'numeric', precision: 10, scale: 2, isNullable: true },
          { name: 'offered_at', type: 'timestamptz', default: 'now()' },
          { name: 'expires_at', type: 'timestamptz', isNullable: false },
          { name: 'responded_at', type: 'timestamptz', isNullable: true },
          ...this.timestamps(),
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'dispatch_offers',
      new TableIndex({ name: 'ix_dispatch_offers_booking', columnNames: ['booking_id'] }),
    );
    await queryRunner.createIndex(
      'dispatch_offers',
      new TableIndex({
        name: 'ix_dispatch_offers_driver_status',
        columnNames: ['driver_id', 'status'],
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('dispatch_offers', true);
    await queryRunner.query(`DROP INDEX IF EXISTS ix_driver_profiles_dispatch`);
    await queryRunner.query(`DROP INDEX IF EXISTS ix_driver_profiles_location`);
    await queryRunner.dropTable('driver_profiles', true);
  }
}
