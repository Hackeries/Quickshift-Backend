import { MigrationInterface, QueryRunner, Table, TableIndex } from 'typeorm';

/**
 * Milestone 10 — compliance. company_settings gets e-way + company-state config; bookings get
 * mining-permit columns; new eway_bills, invoices, invoice_counters tables.
 */
export class CreateComplianceTables1700000000014 implements MigrationInterface {
  name = 'CreateComplianceTables1700000000014';

  private timestamps() {
    return [
      { name: 'created_at', type: 'timestamptz', default: 'now()' },
      { name: 'updated_at', type: 'timestamptz', default: 'now()' },
      { name: 'deleted_at', type: 'timestamptz', isNullable: true },
    ];
  }

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE company_settings ADD COLUMN company_state_code varchar(64)`,
    );
    await queryRunner.query(
      `ALTER TABLE company_settings ADD COLUMN eway_threshold numeric(14,2) NOT NULL DEFAULT 50000`,
    );
    await queryRunner.query(
      `ALTER TABLE company_settings ADD COLUMN eway_validity_km_per_day int NOT NULL DEFAULT 200`,
    );

    await queryRunner.query(`ALTER TABLE bookings ADD COLUMN mining_permit_number varchar(128)`);
    await queryRunner.query(`ALTER TABLE bookings ADD COLUMN mining_permit_doc_key varchar(512)`);

    await queryRunner.createTable(
      new Table({
        name: 'eway_bills',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
          { name: 'booking_id', type: 'uuid', isNullable: false },
          { name: 'status', type: 'varchar', length: '16', default: `'not_required'` },
          { name: 'is_interstate', type: 'boolean', default: false },
          { name: 'goods_value', type: 'numeric', precision: 14, scale: 2, default: 0 },
          { name: 'threshold_applied', type: 'numeric', precision: 14, scale: 2, default: 0 },
          { name: 'ewb_number', type: 'varchar', length: '32', isNullable: true },
          { name: 'source', type: 'varchar', length: '24', isNullable: true },
          { name: 'valid_until', type: 'timestamptz', isNullable: true },
          ...this.timestamps(),
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'eway_bills',
      new TableIndex({
        name: 'uq_eway_bills_booking',
        columnNames: ['booking_id'],
        isUnique: true,
      }),
    );

    await queryRunner.createTable(
      new Table({
        name: 'invoices',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
          { name: 'booking_id', type: 'uuid', isNullable: false },
          { name: 'invoice_number', type: 'varchar', length: '32', isNullable: false },
          { name: 'financial_year', type: 'varchar', length: '9', isNullable: false },
          { name: 'customer_id', type: 'uuid', isNullable: false },
          { name: 'gst_treatment', type: 'varchar', length: '16', isNullable: false },
          { name: 'taxable_value_paise', type: 'bigint', isNullable: false },
          { name: 'cgst_paise', type: 'bigint', default: 0 },
          { name: 'sgst_paise', type: 'bigint', default: 0 },
          { name: 'igst_paise', type: 'bigint', default: 0 },
          { name: 'total_paise', type: 'bigint', isNullable: false },
          { name: 'seller_gstin', type: 'varchar', length: '32', isNullable: true },
          { name: 'seller_legal_name', type: 'varchar', length: '256', isNullable: true },
          { name: 'issued_at', type: 'timestamptz', default: 'now()' },
          ...this.timestamps(),
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'invoices',
      new TableIndex({ name: 'uq_invoices_booking', columnNames: ['booking_id'], isUnique: true }),
    );
    await queryRunner.createIndex(
      'invoices',
      new TableIndex({
        name: 'uq_invoices_number',
        columnNames: ['invoice_number'],
        isUnique: true,
      }),
    );

    await queryRunner.createTable(
      new Table({
        name: 'invoice_counters',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
          { name: 'financial_year', type: 'varchar', length: '9', isNullable: false },
          { name: 'last_seq', type: 'int', default: 0 },
          ...this.timestamps(),
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'invoice_counters',
      new TableIndex({
        name: 'uq_invoice_counters_fy',
        columnNames: ['financial_year'],
        isUnique: true,
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('invoice_counters', true);
    await queryRunner.dropTable('invoices', true);
    await queryRunner.dropTable('eway_bills', true);
    await queryRunner.query(`ALTER TABLE bookings DROP COLUMN IF EXISTS mining_permit_doc_key`);
    await queryRunner.query(`ALTER TABLE bookings DROP COLUMN IF EXISTS mining_permit_number`);
    for (const col of ['company_state_code', 'eway_threshold', 'eway_validity_km_per_day']) {
      await queryRunner.query(`ALTER TABLE company_settings DROP COLUMN IF EXISTS ${col}`);
    }
  }
}
