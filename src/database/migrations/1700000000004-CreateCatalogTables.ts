import { MigrationInterface, QueryRunner, Table, TableIndex } from 'typeorm';

/**
 * Milestone 3 — Catalog & config schema.
 *
 * Vehicle types carry the compatibility attributes the previous build omitted (audit H1);
 * KYC document types carry suspend_on_expiry (audit H3 groundwork). Catalog vocab (body
 * type, unit, etc.) is stored as varchar validated at the app layer, so the vocabulary can
 * grow without ALTER TYPE migrations.
 */
export class CreateCatalogTables1700000000004 implements MigrationInterface {
  name = 'CreateCatalogTables1700000000004';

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
        name: 'service_categories',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
          { name: 'code', type: 'varchar', length: '64', isNullable: false },
          { name: 'name', type: 'varchar', length: '128', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'pricing_mode', type: 'varchar', length: '16', default: `'instant'` },
          { name: 'requires_permit_check', type: 'boolean', default: false },
          { name: 'sort_order', type: 'int', default: 0 },
          { name: 'is_active', type: 'boolean', default: true },
          ...this.timestamps(),
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'service_categories',
      new TableIndex({ name: 'uq_service_categories_code', columnNames: ['code'], isUnique: true }),
    );

    await queryRunner.createTable(
      new Table({
        name: 'vehicle_types',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
          { name: 'code', type: 'varchar', length: '64', isNullable: false },
          { name: 'name', type: 'varchar', length: '128', isNullable: false },
          { name: 'capacity_kg', type: 'int', isNullable: false },
          { name: 'body_type', type: 'varchar', length: '16', isNullable: false },
          { name: 'has_crane', type: 'boolean', default: false },
          { name: 'is_enclosed', type: 'boolean', default: false },
          { name: 'is_flatbed', type: 'boolean', default: false },
          { name: 'max_length_ft', type: 'numeric', precision: 6, scale: 2, isNullable: true },
          { name: 'max_width_ft', type: 'numeric', precision: 6, scale: 2, isNullable: true },
          { name: 'max_height_ft', type: 'numeric', precision: 6, scale: 2, isNullable: true },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'sort_order', type: 'int', default: 0 },
          { name: 'is_active', type: 'boolean', default: true },
          ...this.timestamps(),
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'vehicle_types',
      new TableIndex({ name: 'uq_vehicle_types_code', columnNames: ['code'], isUnique: true }),
    );

    await queryRunner.createTable(
      new Table({
        name: 'materials',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
          { name: 'code', type: 'varchar', length: '64', isNullable: false },
          { name: 'name', type: 'varchar', length: '128', isNullable: false },
          { name: 'category_id', type: 'uuid', isNullable: false },
          { name: 'unit', type: 'varchar', length: '16', isNullable: false },
          { name: 'typical_weight_kg', type: 'numeric', precision: 12, scale: 2, isNullable: true },
          {
            name: 'typical_volume_cft',
            type: 'numeric',
            precision: 12,
            scale: 2,
            isNullable: true,
          },
          { name: 'allowed_vehicle_type_codes', type: 'text', isArray: true, default: `'{}'` },
          { name: 'needs_weatherproofing', type: 'boolean', default: false },
          { name: 'needs_crane_load', type: 'boolean', default: false },
          { name: 'oversized', type: 'boolean', default: false },
          { name: 'fragile', type: 'boolean', default: false },
          { name: 'is_non_trading', type: 'boolean', default: false },
          { name: 'requires_mining_permit', type: 'boolean', default: false },
          { name: 'is_active', type: 'boolean', default: true },
          ...this.timestamps(),
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'materials',
      new TableIndex({ name: 'uq_materials_code', columnNames: ['code'], isUnique: true }),
    );
    await queryRunner.createIndex(
      'materials',
      new TableIndex({ name: 'ix_materials_category', columnNames: ['category_id'] }),
    );

    await queryRunner.createTable(
      new Table({
        name: 'kyc_document_types',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
          { name: 'code', type: 'varchar', length: '64', isNullable: false },
          { name: 'name', type: 'varchar', length: '128', isNullable: false },
          { name: 'applies_to', type: 'varchar', length: '16', isNullable: false },
          { name: 'is_mandatory', type: 'boolean', default: true },
          { name: 'requires_expiry', type: 'boolean', default: false },
          { name: 'suspend_on_expiry', type: 'boolean', default: false },
          { name: 'sort_order', type: 'int', default: 0 },
          { name: 'is_active', type: 'boolean', default: true },
          ...this.timestamps(),
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'kyc_document_types',
      new TableIndex({ name: 'uq_kyc_document_types_code', columnNames: ['code'], isUnique: true }),
    );

    await queryRunner.createTable(
      new Table({
        name: 'service_cities',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
          { name: 'name', type: 'varchar', length: '128', isNullable: false },
          { name: 'state', type: 'varchar', length: '128', isNullable: false },
          { name: 'center_lat', type: 'numeric', precision: 9, scale: 6, isNullable: false },
          { name: 'center_lng', type: 'numeric', precision: 9, scale: 6, isNullable: false },
          {
            name: 'geofence_radius_km',
            type: 'numeric',
            precision: 6,
            scale: 2,
            isNullable: false,
          },
          { name: 'is_active', type: 'boolean', default: true },
          ...this.timestamps(),
        ],
      }),
      true,
    );

    await queryRunner.createTable(
      new Table({
        name: 'company_settings',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
          { name: 'singleton_guard', type: 'boolean', default: true },
          { name: 'legal_name', type: 'varchar', length: '256', isNullable: true },
          { name: 'address', type: 'text', isNullable: true },
          { name: 'gstin', type: 'varchar', length: '32', isNullable: true },
          { name: 'pan', type: 'varchar', length: '16', isNullable: true },
          { name: 'cin', type: 'varchar', length: '32', isNullable: true },
          { name: 'invoice_prefix', type: 'varchar', length: '16', isNullable: true },
          { name: 'support_phone', type: 'varchar', length: '20', isNullable: true },
          { name: 'support_email', type: 'varchar', length: '128', isNullable: true },
          ...this.timestamps(),
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'company_settings',
      new TableIndex({
        name: 'uq_company_settings_singleton',
        columnNames: ['singleton_guard'],
        isUnique: true,
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('company_settings', true);
    await queryRunner.dropTable('service_cities', true);
    await queryRunner.dropTable('kyc_document_types', true);
    await queryRunner.dropTable('materials', true);
    await queryRunner.dropTable('vehicle_types', true);
    await queryRunner.dropTable('service_categories', true);
  }
}
