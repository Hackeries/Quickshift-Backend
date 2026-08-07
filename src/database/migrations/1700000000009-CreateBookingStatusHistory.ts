import { MigrationInterface, QueryRunner, Table, TableIndex } from 'typeorm';

/** Milestone 6 — append-only booking status history. */
export class CreateBookingStatusHistory1700000000009 implements MigrationInterface {
  name = 'CreateBookingStatusHistory1700000000009';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'booking_status_history',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
          { name: 'booking_id', type: 'uuid', isNullable: false },
          { name: 'from_status', type: 'varchar', length: '16', isNullable: true },
          { name: 'to_status', type: 'varchar', length: '16', isNullable: false },
          { name: 'actor_type', type: 'varchar', length: '16', isNullable: false },
          { name: 'actor_id', type: 'uuid', isNullable: true },
          { name: 'reason', type: 'text', isNullable: true },
          { name: 'metadata', type: 'jsonb', default: `'{}'` },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
          { name: 'deleted_at', type: 'timestamptz', isNullable: true },
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'booking_status_history',
      new TableIndex({ name: 'ix_booking_status_history_booking', columnNames: ['booking_id'] }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('booking_status_history', true);
  }
}
