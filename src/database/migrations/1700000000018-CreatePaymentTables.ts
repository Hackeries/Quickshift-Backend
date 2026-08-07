import { MigrationInterface, QueryRunner, Table, TableIndex } from 'typeorm';

/** Production payments — payment orders, refunds, and a booking payment_status column. */
export class CreatePaymentTables1700000000018 implements MigrationInterface {
  name = 'CreatePaymentTables1700000000018';

  private timestamps() {
    return [
      { name: 'created_at', type: 'timestamptz', default: 'now()' },
      { name: 'updated_at', type: 'timestamptz', default: 'now()' },
      { name: 'deleted_at', type: 'timestamptz', isNullable: true },
    ];
  }

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE bookings ADD COLUMN payment_status varchar(16) NOT NULL DEFAULT 'unpaid'`,
    );

    await queryRunner.createTable(
      new Table({
        name: 'payment_orders',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
          { name: 'booking_id', type: 'uuid', isNullable: false },
          { name: 'customer_id', type: 'uuid', isNullable: false },
          { name: 'amount_paise', type: 'bigint', isNullable: false },
          { name: 'amount_refunded_paise', type: 'bigint', default: 0 },
          { name: 'currency', type: 'varchar', length: '3', default: `'INR'` },
          { name: 'status', type: 'varchar', length: '24', default: `'created'` },
          { name: 'gateway_order_id', type: 'varchar', length: '128', isNullable: false },
          { name: 'gateway_payment_id', type: 'varchar', length: '128', isNullable: true },
          { name: 'captured_at', type: 'timestamptz', isNullable: true },
          ...this.timestamps(),
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'payment_orders',
      new TableIndex({
        name: 'uq_payment_orders_booking',
        columnNames: ['booking_id'],
        isUnique: true,
      }),
    );
    await queryRunner.createIndex(
      'payment_orders',
      new TableIndex({
        name: 'uq_payment_orders_gateway_order',
        columnNames: ['gateway_order_id'],
        isUnique: true,
      }),
    );

    await queryRunner.createTable(
      new Table({
        name: 'refunds',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
          { name: 'payment_order_id', type: 'uuid', isNullable: false },
          { name: 'booking_id', type: 'uuid', isNullable: false },
          { name: 'amount_paise', type: 'bigint', isNullable: false },
          { name: 'status', type: 'varchar', length: '16', default: `'pending'` },
          { name: 'gateway_refund_id', type: 'varchar', length: '128', isNullable: true },
          { name: 'reason', type: 'text', isNullable: true },
          ...this.timestamps(),
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'refunds',
      new TableIndex({ name: 'ix_refunds_order', columnNames: ['payment_order_id'] }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('refunds', true);
    await queryRunner.dropTable('payment_orders', true);
    await queryRunner.query(`ALTER TABLE bookings DROP COLUMN IF EXISTS payment_status`);
  }
}
