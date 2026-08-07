import { MigrationInterface, QueryRunner, Table, TableIndex } from 'typeorm';

/** Milestone 13 — driver KYC documents (verification + expiry-driven suspension, audit H3). */
export class CreateKycDocuments1700000000017 implements MigrationInterface {
  name = 'CreateKycDocuments1700000000017';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'driver_kyc_documents',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
          { name: 'driver_id', type: 'uuid', isNullable: false },
          { name: 'document_type_code', type: 'varchar', length: '64', isNullable: false },
          { name: 'document_number', type: 'varchar', length: '128', isNullable: true },
          { name: 'doc_key', type: 'varchar', length: '512', isNullable: true },
          { name: 'issued_at', type: 'timestamptz', isNullable: true },
          { name: 'expires_at', type: 'timestamptz', isNullable: true },
          { name: 'status', type: 'varchar', length: '16', default: `'pending'` },
          { name: 'reviewer_id', type: 'uuid', isNullable: true },
          { name: 'review_notes', type: 'text', isNullable: true },
          { name: 'verified_at', type: 'timestamptz', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
          { name: 'deleted_at', type: 'timestamptz', isNullable: true },
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'driver_kyc_documents',
      new TableIndex({
        name: 'uq_driver_kyc_driver_type',
        columnNames: ['driver_id', 'document_type_code'],
        isUnique: true,
      }),
    );
    await queryRunner.createIndex(
      'driver_kyc_documents',
      new TableIndex({ name: 'ix_driver_kyc_driver', columnNames: ['driver_id'] }),
    );
    await queryRunner.createIndex(
      'driver_kyc_documents',
      new TableIndex({ name: 'ix_driver_kyc_expiry', columnNames: ['expires_at'] }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('driver_kyc_documents', true);
  }
}
