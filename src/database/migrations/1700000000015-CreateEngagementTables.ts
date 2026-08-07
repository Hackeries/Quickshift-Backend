import { MigrationInterface, QueryRunner, Table, TableIndex } from 'typeorm';

/**
 * Milestone 11 — quotation flow, ratings, fleet, notifications. Adds the driver rating
 * aggregate to driver_profiles and four new tables.
 */
export class CreateEngagementTables1700000000015 implements MigrationInterface {
  name = 'CreateEngagementTables1700000000015';

  private timestamps() {
    return [
      { name: 'created_at', type: 'timestamptz', default: 'now()' },
      { name: 'updated_at', type: 'timestamptz', default: 'now()' },
      { name: 'deleted_at', type: 'timestamptz', isNullable: true },
    ];
  }

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE driver_profiles ADD COLUMN rating_avg numeric(3,2) NOT NULL DEFAULT 0`,
    );
    await queryRunner.query(
      `ALTER TABLE driver_profiles ADD COLUMN rating_count int NOT NULL DEFAULT 0`,
    );

    // --- quotation_requests ---
    await queryRunner.createTable(
      new Table({
        name: 'quotation_requests',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
          { name: 'customer_id', type: 'uuid', isNullable: false },
          { name: 'category_code', type: 'varchar', length: '64', isNullable: false },
          { name: 'material_id', type: 'uuid', isNullable: false },
          { name: 'vehicle_type_code', type: 'varchar', length: '64', isNullable: false },
          { name: 'pickup', type: 'jsonb', isNullable: false },
          { name: 'drop', type: 'jsonb', isNullable: false },
          { name: 'distance_km', type: 'numeric', precision: 8, scale: 2, default: 0 },
          { name: 'declared_weight_kg', type: 'numeric', precision: 10, scale: 2, default: 0 },
          { name: 'declared_goods_value', type: 'numeric', precision: 14, scale: 2, default: 0 },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'photo_keys', type: 'text', isArray: true, default: `'{}'` },
          { name: 'status', type: 'varchar', length: '16', default: `'requested'` },
          { name: 'quoted_amount_paise', type: 'bigint', isNullable: true },
          { name: 'quote_notes', type: 'text', isNullable: true },
          { name: 'quoted_by', type: 'uuid', isNullable: true },
          { name: 'quoted_at', type: 'timestamptz', isNullable: true },
          { name: 'expires_at', type: 'timestamptz', isNullable: true },
          { name: 'booking_id', type: 'uuid', isNullable: true },
          ...this.timestamps(),
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'quotation_requests',
      new TableIndex({ name: 'ix_quotation_customer', columnNames: ['customer_id'] }),
    );

    // --- ratings ---
    await queryRunner.createTable(
      new Table({
        name: 'ratings',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
          { name: 'booking_id', type: 'uuid', isNullable: false },
          { name: 'rater_type', type: 'varchar', length: '16', isNullable: false },
          { name: 'rater_id', type: 'uuid', isNullable: false },
          { name: 'ratee_id', type: 'uuid', isNullable: false },
          { name: 'stars', type: 'int', isNullable: false },
          { name: 'comment', type: 'text', isNullable: true },
          ...this.timestamps(),
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'ratings',
      new TableIndex({
        name: 'uq_ratings_booking_rater',
        columnNames: ['booking_id', 'rater_type'],
        isUnique: true,
      }),
    );
    await queryRunner.createIndex(
      'ratings',
      new TableIndex({ name: 'ix_ratings_ratee', columnNames: ['ratee_id'] }),
    );

    // --- driver_vehicles ---
    await queryRunner.createTable(
      new Table({
        name: 'driver_vehicles',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
          { name: 'driver_id', type: 'uuid', isNullable: false },
          { name: 'vehicle_type_code', type: 'varchar', length: '64', isNullable: false },
          { name: 'registration_number', type: 'varchar', length: '32', isNullable: false },
          { name: 'make', type: 'varchar', length: '64', isNullable: true },
          { name: 'model', type: 'varchar', length: '64', isNullable: true },
          { name: 'is_active', type: 'boolean', default: true },
          ...this.timestamps(),
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'driver_vehicles',
      new TableIndex({ name: 'ix_driver_vehicles_driver', columnNames: ['driver_id'] }),
    );
    await queryRunner.createIndex(
      'driver_vehicles',
      new TableIndex({
        name: 'uq_driver_vehicles_registration',
        columnNames: ['registration_number'],
        isUnique: true,
      }),
    );

    // --- device_tokens ---
    await queryRunner.createTable(
      new Table({
        name: 'device_tokens',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
          { name: 'user_id', type: 'uuid', isNullable: false },
          { name: 'platform', type: 'varchar', length: '16', isNullable: false },
          { name: 'token', type: 'varchar', length: '512', isNullable: false },
          { name: 'is_active', type: 'boolean', default: true },
          ...this.timestamps(),
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'device_tokens',
      new TableIndex({ name: 'ix_device_tokens_user', columnNames: ['user_id'] }),
    );
    await queryRunner.createIndex(
      'device_tokens',
      new TableIndex({ name: 'uq_device_tokens_token', columnNames: ['token'], isUnique: true }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('device_tokens', true);
    await queryRunner.dropTable('driver_vehicles', true);
    await queryRunner.dropTable('ratings', true);
    await queryRunner.dropTable('quotation_requests', true);
    await queryRunner.query(`ALTER TABLE driver_profiles DROP COLUMN IF EXISTS rating_count`);
    await queryRunner.query(`ALTER TABLE driver_profiles DROP COLUMN IF EXISTS rating_avg`);
  }
}
