import { MigrationInterface, QueryRunner, Table, TableIndex } from 'typeorm';

/**
 * Milestone 4 — Pricing & fare engine schema.
 *
 * pricing_versions (immutable once published), vehicle_rates (every money knob defaults to
 * 0 — RATES_NOT_CONFIGURED until published), commission_rules, coupons. Column names match
 * the entities exactly.
 */
export class CreatePricingTables1700000000006 implements MigrationInterface {
  name = 'CreatePricingTables1700000000006';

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
        name: 'pricing_versions',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
          { name: 'version_number', type: 'int', isNullable: false },
          { name: 'status', type: 'varchar', length: '16', default: `'draft'` },
          { name: 'notes', type: 'text', isNullable: true },
          { name: 'published_at', type: 'timestamptz', isNullable: true },
          { name: 'published_by', type: 'uuid', isNullable: true },
          ...this.timestamps(),
        ],
      }),
      true,
    );

    await queryRunner.createTable(
      new Table({
        name: 'vehicle_rates',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
          { name: 'pricing_version_id', type: 'uuid', isNullable: false },
          { name: 'vehicle_type_code', type: 'varchar', length: '64', isNullable: false },
          { name: 'base_fare', type: 'numeric', precision: 12, scale: 2, default: 0 },
          { name: 'included_km', type: 'numeric', precision: 8, scale: 2, default: 0 },
          { name: 'per_km_slabs', type: 'jsonb', default: `'[]'` },
          { name: 'minimum_fare', type: 'numeric', precision: 12, scale: 2, default: 0 },
          {
            name: 'weight_surcharge_per_tonne',
            type: 'numeric',
            precision: 12,
            scale: 2,
            default: 0,
          },
          { name: 'free_weight_baseline_kg', type: 'numeric', precision: 12, scale: 2, default: 0 },
          {
            name: 'loading_unloading_per_labour',
            type: 'numeric',
            precision: 12,
            scale: 2,
            default: 0,
          },
          { name: 'free_waiting_minutes', type: 'int', default: 0 },
          { name: 'waiting_per_minute', type: 'numeric', precision: 12, scale: 2, default: 0 },
          { name: 'night_surcharge_pct', type: 'numeric', precision: 5, scale: 2, default: 0 },
          { name: 'additional_stop_charge', type: 'numeric', precision: 12, scale: 2, default: 0 },
          { name: 'gst_pct', type: 'numeric', precision: 5, scale: 2, default: 0 },
          ...this.timestamps(),
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'vehicle_rates',
      new TableIndex({ name: 'ix_vehicle_rates_version', columnNames: ['pricing_version_id'] }),
    );
    await queryRunner.createIndex(
      'vehicle_rates',
      new TableIndex({
        name: 'uq_vehicle_rates_version_vehicle',
        columnNames: ['pricing_version_id', 'vehicle_type_code'],
        isUnique: true,
      }),
    );

    await queryRunner.createTable(
      new Table({
        name: 'commission_rules',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
          { name: 'category_code', type: 'varchar', length: '64', isNullable: false },
          { name: 'commission_pct', type: 'numeric', precision: 5, scale: 2, default: 0 },
          { name: 'is_active', type: 'boolean', default: true },
          ...this.timestamps(),
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'commission_rules',
      new TableIndex({
        name: 'uq_commission_rules_category',
        columnNames: ['category_code'],
        isUnique: true,
      }),
    );

    await queryRunner.createTable(
      new Table({
        name: 'coupons',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
          { name: 'code', type: 'varchar', length: '64', isNullable: false },
          { name: 'type', type: 'varchar', length: '16', isNullable: false },
          { name: 'value', type: 'numeric', precision: 12, scale: 2, isNullable: false },
          { name: 'max_discount', type: 'numeric', precision: 12, scale: 2, isNullable: true },
          { name: 'min_fare', type: 'numeric', precision: 12, scale: 2, default: 0 },
          { name: 'valid_from', type: 'timestamptz', isNullable: true },
          { name: 'valid_to', type: 'timestamptz', isNullable: true },
          { name: 'is_active', type: 'boolean', default: true },
          ...this.timestamps(),
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'coupons',
      new TableIndex({ name: 'uq_coupons_code', columnNames: ['code'], isUnique: true }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('coupons', true);
    await queryRunner.dropTable('commission_rules', true);
    await queryRunner.dropTable('vehicle_rates', true);
    await queryRunner.dropTable('pricing_versions', true);
  }
}
