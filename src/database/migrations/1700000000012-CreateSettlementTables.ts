import { MigrationInterface, QueryRunner, Table, TableIndex } from 'typeorm';

/**
 * Milestone 8 (part 2) — driver wallets, append-only ledger, settlements, payouts. All money
 * is stored as bigint minor units (paise). The wallet balance is reconcilable as the sum of
 * its ledger entries.
 */
export class CreateSettlementTables1700000000012 implements MigrationInterface {
  name = 'CreateSettlementTables1700000000012';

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
        name: 'driver_wallets',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
          { name: 'driver_id', type: 'uuid', isNullable: false },
          { name: 'balance_paise', type: 'bigint', default: 0 },
          { name: 'currency', type: 'varchar', length: '3', default: `'INR'` },
          ...this.timestamps(),
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'driver_wallets',
      new TableIndex({
        name: 'uq_driver_wallets_driver',
        columnNames: ['driver_id'],
        isUnique: true,
      }),
    );

    await queryRunner.createTable(
      new Table({
        name: 'wallet_ledger_entries',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
          { name: 'wallet_id', type: 'uuid', isNullable: false },
          { name: 'driver_id', type: 'uuid', isNullable: false },
          { name: 'entry_type', type: 'varchar', length: '24', isNullable: false },
          { name: 'amount_paise', type: 'bigint', isNullable: false },
          { name: 'balance_after_paise', type: 'bigint', isNullable: false },
          { name: 'booking_id', type: 'uuid', isNullable: true },
          { name: 'settlement_id', type: 'uuid', isNullable: true },
          { name: 'payout_id', type: 'uuid', isNullable: true },
          { name: 'description', type: 'text', isNullable: true },
          ...this.timestamps(),
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'wallet_ledger_entries',
      new TableIndex({ name: 'ix_wallet_ledger_wallet', columnNames: ['wallet_id'] }),
    );
    await queryRunner.createIndex(
      'wallet_ledger_entries',
      new TableIndex({ name: 'ix_wallet_ledger_booking', columnNames: ['booking_id'] }),
    );

    await queryRunner.createTable(
      new Table({
        name: 'settlements',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
          { name: 'booking_id', type: 'uuid', isNullable: false },
          { name: 'driver_id', type: 'uuid', isNullable: false },
          { name: 'gross_earning_paise', type: 'bigint', isNullable: false },
          { name: 'commission_paise', type: 'bigint', isNullable: false },
          { name: 'tds_paise', type: 'bigint', isNullable: false },
          { name: 'net_earning_paise', type: 'bigint', isNullable: false },
          { name: 'tds_rate_pct', type: 'numeric', precision: 5, scale: 2, isNullable: false },
          { name: 'status', type: 'varchar', length: '16', default: `'settled'` },
          { name: 'settled_at', type: 'timestamptz', default: 'now()' },
          ...this.timestamps(),
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'settlements',
      new TableIndex({
        name: 'uq_settlements_booking',
        columnNames: ['booking_id'],
        isUnique: true,
      }),
    );
    await queryRunner.createIndex(
      'settlements',
      new TableIndex({ name: 'ix_settlements_driver', columnNames: ['driver_id'] }),
    );

    await queryRunner.createTable(
      new Table({
        name: 'payouts',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
          { name: 'driver_id', type: 'uuid', isNullable: false },
          { name: 'amount_paise', type: 'bigint', isNullable: false },
          { name: 'status', type: 'varchar', length: '16', default: `'pending'` },
          { name: 'reference', type: 'varchar', length: '64', isNullable: true },
          { name: 'requested_by', type: 'uuid', isNullable: true },
          { name: 'processed_at', type: 'timestamptz', isNullable: true },
          { name: 'failure_reason', type: 'text', isNullable: true },
          ...this.timestamps(),
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'payouts',
      new TableIndex({ name: 'ix_payouts_driver', columnNames: ['driver_id'] }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('payouts', true);
    await queryRunner.dropTable('settlements', true);
    await queryRunner.dropTable('wallet_ledger_entries', true);
    await queryRunner.dropTable('driver_wallets', true);
  }
}
