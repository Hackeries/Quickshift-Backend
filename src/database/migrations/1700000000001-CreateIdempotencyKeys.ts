import { MigrationInterface, QueryRunner, Table, TableIndex } from 'typeorm';

export class CreateIdempotencyKeys1700000000001 implements MigrationInterface {
  name = 'CreateIdempotencyKeys1700000000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'idempotency_keys',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            default: 'uuid_generate_v4()',
          },
          { name: 'idempotency_key', type: 'varchar', length: '255', isNullable: false },
          { name: 'method', type: 'varchar', length: '10', isNullable: false },
          { name: 'path', type: 'varchar', length: '512', isNullable: false },
          { name: 'request_hash', type: 'char', length: '64', isNullable: false },
          { name: 'response_status', type: 'int', isNullable: true },
          { name: 'response_body', type: 'text', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'completed_at', type: 'timestamptz', isNullable: true },
          { name: 'expires_at', type: 'timestamptz', isNullable: false },
        ],
      }),
      true,
    );

    await queryRunner.createIndex(
      'idempotency_keys',
      new TableIndex({
        name: 'uq_idempotency_key_scope',
        columnNames: ['idempotency_key', 'method', 'path'],
        isUnique: true,
      }),
    );

    // Supports the periodic cleanup of expired records.
    await queryRunner.createIndex(
      'idempotency_keys',
      new TableIndex({
        name: 'ix_idempotency_expires_at',
        columnNames: ['expires_at'],
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('idempotency_keys', true);
  }
}
