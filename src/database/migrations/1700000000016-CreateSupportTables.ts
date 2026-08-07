import { MigrationInterface, QueryRunner, Table, TableIndex } from 'typeorm';

/** Milestone 12 — support ticketing. Analytics is read-only over existing tables (no schema). */
export class CreateSupportTables1700000000016 implements MigrationInterface {
  name = 'CreateSupportTables1700000000016';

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
        name: 'support_tickets',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
          { name: 'raised_by_type', type: 'varchar', length: '16', isNullable: false },
          { name: 'raised_by_id', type: 'uuid', isNullable: false },
          { name: 'booking_id', type: 'uuid', isNullable: true },
          { name: 'subject', type: 'varchar', length: '200', isNullable: false },
          { name: 'description', type: 'text', isNullable: false },
          { name: 'priority', type: 'varchar', length: '16', default: `'medium'` },
          { name: 'status', type: 'varchar', length: '16', default: `'open'` },
          { name: 'assigned_to', type: 'uuid', isNullable: true },
          { name: 'resolved_at', type: 'timestamptz', isNullable: true },
          ...this.timestamps(),
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'support_tickets',
      new TableIndex({ name: 'ix_support_tickets_raiser', columnNames: ['raised_by_id'] }),
    );
    await queryRunner.createIndex(
      'support_tickets',
      new TableIndex({ name: 'ix_support_tickets_status', columnNames: ['status'] }),
    );

    await queryRunner.createTable(
      new Table({
        name: 'support_messages',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
          { name: 'ticket_id', type: 'uuid', isNullable: false },
          { name: 'author_type', type: 'varchar', length: '16', isNullable: false },
          { name: 'author_id', type: 'uuid', isNullable: false },
          { name: 'body', type: 'text', isNullable: false },
          ...this.timestamps(),
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'support_messages',
      new TableIndex({ name: 'ix_support_messages_ticket', columnNames: ['ticket_id'] }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('support_messages', true);
    await queryRunner.dropTable('support_tickets', true);
  }
}
