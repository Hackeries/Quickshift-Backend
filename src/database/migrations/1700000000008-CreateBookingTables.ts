import { MigrationInterface, QueryRunner, Table, TableIndex } from 'typeorm';

/**
 * Milestone 5 — Compatibility & booking creation schema.
 *
 * booking_quotes: short-lived priced quotes (persisted for audit + conversion analytics).
 * bookings: confirmed bookings with the FROZEN fare snapshot + pricing_version_id, plus
 * pickup_state/drop_state promoted to columns for M10 interstate e-way/permit queries and
 * declared_goods_value captured at the source (audit H2).
 */
export class CreateBookingTables1700000000008 implements MigrationInterface {
  name = 'CreateBookingTables1700000000008';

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
        name: 'booking_quotes',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
          { name: 'customer_id', type: 'uuid', isNullable: false },
          { name: 'category_code', type: 'varchar', length: '64', isNullable: false },
          { name: 'material_id', type: 'uuid', isNullable: false },
          { name: 'vehicle_type_code', type: 'varchar', length: '64', isNullable: false },
          { name: 'pickup', type: 'jsonb', isNullable: false },
          { name: 'drop', type: 'jsonb', isNullable: false },
          { name: 'distance_km', type: 'numeric', precision: 8, scale: 2, isNullable: false },
          {
            name: 'declared_weight_kg',
            type: 'numeric',
            precision: 12,
            scale: 2,
            isNullable: false,
          },
          { name: 'declared_goods_value', type: 'numeric', precision: 14, scale: 2, default: 0 },
          { name: 'extras', type: 'jsonb', default: `'{}'` },
          { name: 'pricing_version_id', type: 'uuid', isNullable: false },
          { name: 'fare_breakdown', type: 'jsonb', isNullable: false },
          { name: 'customer_payable', type: 'numeric', precision: 14, scale: 2, isNullable: false },
          { name: 'status', type: 'varchar', length: '16', default: `'active'` },
          { name: 'expires_at', type: 'timestamptz', isNullable: false },
          ...this.timestamps(),
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'booking_quotes',
      new TableIndex({ name: 'ix_booking_quotes_customer', columnNames: ['customer_id'] }),
    );
    await queryRunner.createIndex(
      'booking_quotes',
      new TableIndex({ name: 'ix_booking_quotes_expires', columnNames: ['expires_at'] }),
    );

    await queryRunner.createTable(
      new Table({
        name: 'bookings',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
          { name: 'booking_code', type: 'varchar', length: '24', isNullable: false },
          { name: 'customer_id', type: 'uuid', isNullable: false },
          { name: 'category_code', type: 'varchar', length: '64', isNullable: false },
          { name: 'material_id', type: 'uuid', isNullable: false },
          { name: 'vehicle_type_code', type: 'varchar', length: '64', isNullable: false },
          { name: 'pickup', type: 'jsonb', isNullable: false },
          { name: 'drop', type: 'jsonb', isNullable: false },
          { name: 'pickup_state', type: 'varchar', length: '128', isNullable: false },
          { name: 'drop_state', type: 'varchar', length: '128', isNullable: false },
          { name: 'distance_km', type: 'numeric', precision: 8, scale: 2, isNullable: false },
          {
            name: 'declared_weight_kg',
            type: 'numeric',
            precision: 12,
            scale: 2,
            isNullable: false,
          },
          { name: 'declared_goods_value', type: 'numeric', precision: 14, scale: 2, default: 0 },
          { name: 'material_photo_keys', type: 'text', isArray: true, default: `'{}'` },
          { name: 'scheduled_at', type: 'timestamptz', isNullable: true },
          { name: 'extras', type: 'jsonb', default: `'{}'` },
          { name: 'pricing_version_id', type: 'uuid', isNullable: false },
          { name: 'fare_breakdown', type: 'jsonb', isNullable: false },
          { name: 'customer_payable', type: 'numeric', precision: 14, scale: 2, isNullable: false },
          { name: 'quote_id', type: 'uuid', isNullable: true },
          { name: 'status', type: 'varchar', length: '16', default: `'created'` },
          ...this.timestamps(),
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'bookings',
      new TableIndex({ name: 'uq_bookings_code', columnNames: ['booking_code'], isUnique: true }),
    );
    await queryRunner.createIndex(
      'bookings',
      new TableIndex({ name: 'ix_bookings_customer', columnNames: ['customer_id'] }),
    );
    await queryRunner.createIndex(
      'bookings',
      new TableIndex({ name: 'ix_bookings_status', columnNames: ['status'] }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('bookings', true);
    await queryRunner.dropTable('booking_quotes', true);
  }
}
