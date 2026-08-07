import { MigrationInterface, QueryRunner, Table, TableIndex } from 'typeorm';

/**
 * Milestone 2 — Auth & RBAC schema.
 *
 * Creates the enum types and four tables: users (app users), admin_users, refresh_tokens
 * (the rotation/reuse-detection ledger), and audit_logs (append-only).
 */
export class CreateAuthTables1700000000002 implements MigrationInterface {
  name = 'CreateAuthTables1700000000002';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // --- Enum types ---
    await queryRunner.query(`CREATE TYPE "app_role" AS ENUM ('customer', 'driver')`);
    await queryRunner.query(`CREATE TYPE "admin_role" AS ENUM ('super_admin', 'ops', 'finance')`);
    await queryRunner.query(
      `CREATE TYPE "account_status" AS ENUM ('active', 'suspended', 'blocked')`,
    );
    await queryRunner.query(`CREATE TYPE "auth_audience" AS ENUM ('app', 'admin')`);
    await queryRunner.query(`CREATE TYPE "subject_type" AS ENUM ('user', 'admin', 'system')`);

    // --- users ---
    await queryRunner.createTable(
      new Table({
        name: 'users',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
          { name: 'phone', type: 'varchar', length: '20', isNullable: false },
          { name: 'role', type: 'app_role', isNullable: false },
          { name: 'status', type: 'account_status', default: `'active'`, isNullable: false },
          { name: 'provider_uid', type: 'varchar', length: '255', isNullable: false },
          { name: 'last_login_at', type: 'timestamptz', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
          { name: 'deleted_at', type: 'timestamptz', isNullable: true },
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'users',
      new TableIndex({ name: 'uq_users_phone', columnNames: ['phone'], isUnique: true }),
    );
    await queryRunner.createIndex(
      'users',
      new TableIndex({
        name: 'uq_users_provider_uid',
        columnNames: ['provider_uid'],
        isUnique: true,
      }),
    );

    // --- admin_users ---
    await queryRunner.createTable(
      new Table({
        name: 'admin_users',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
          { name: 'email', type: 'varchar', length: '255', isNullable: false },
          { name: 'password_hash', type: 'varchar', length: '255', isNullable: false },
          { name: 'role', type: 'admin_role', isNullable: false },
          { name: 'status', type: 'account_status', default: `'active'`, isNullable: false },
          { name: 'must_change_password', type: 'boolean', default: false },
          { name: 'last_login_at', type: 'timestamptz', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
          { name: 'deleted_at', type: 'timestamptz', isNullable: true },
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'admin_users',
      new TableIndex({ name: 'uq_admin_users_email', columnNames: ['email'], isUnique: true }),
    );

    // --- refresh_tokens ---
    await queryRunner.createTable(
      new Table({
        name: 'refresh_tokens',
        columns: [
          { name: 'jti', type: 'uuid', isPrimary: true },
          { name: 'family_id', type: 'uuid', isNullable: false },
          { name: 'subject_type', type: 'subject_type', isNullable: false },
          { name: 'subject_id', type: 'uuid', isNullable: false },
          { name: 'audience', type: 'auth_audience', isNullable: false },
          { name: 'role', type: 'varchar', length: '32', isNullable: false },
          { name: 'token_hash', type: 'char', length: '64', isNullable: false },
          { name: 'expires_at', type: 'timestamptz', isNullable: false },
          { name: 'rotated_at', type: 'timestamptz', isNullable: true },
          { name: 'revoked_at', type: 'timestamptz', isNullable: true },
          { name: 'revoked_reason', type: 'varchar', length: '64', isNullable: true },
          { name: 'ip', type: 'varchar', length: '64', isNullable: true },
          { name: 'user_agent', type: 'varchar', length: '512', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'refresh_tokens',
      new TableIndex({ name: 'ix_refresh_tokens_family', columnNames: ['family_id'] }),
    );
    await queryRunner.createIndex(
      'refresh_tokens',
      new TableIndex({ name: 'ix_refresh_tokens_subject', columnNames: ['subject_id'] }),
    );

    // --- audit_logs ---
    await queryRunner.createTable(
      new Table({
        name: 'audit_logs',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
          { name: 'actor_type', type: 'subject_type', isNullable: false },
          { name: 'actor_id', type: 'uuid', isNullable: true },
          { name: 'action', type: 'varchar', length: '128', isNullable: false },
          { name: 'endpoint', type: 'varchar', length: '512', isNullable: true },
          { name: 'entity_type', type: 'varchar', length: '64', isNullable: true },
          { name: 'entity_id', type: 'varchar', length: '64', isNullable: true },
          { name: 'before', type: 'jsonb', isNullable: true },
          { name: 'after', type: 'jsonb', isNullable: true },
          { name: 'ip', type: 'varchar', length: '64', isNullable: true },
          { name: 'request_id', type: 'varchar', length: '64', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );
    await queryRunner.createIndex(
      'audit_logs',
      new TableIndex({ name: 'ix_audit_actor', columnNames: ['actor_id'] }),
    );
    await queryRunner.createIndex(
      'audit_logs',
      new TableIndex({ name: 'ix_audit_action', columnNames: ['action'] }),
    );
    await queryRunner.createIndex(
      'audit_logs',
      new TableIndex({ name: 'ix_audit_created_at', columnNames: ['created_at'] }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('audit_logs', true);
    await queryRunner.dropTable('refresh_tokens', true);
    await queryRunner.dropTable('admin_users', true);
    await queryRunner.dropTable('users', true);
    await queryRunner.query(`DROP TYPE IF EXISTS "subject_type"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "auth_audience"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "account_status"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "admin_role"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "app_role"`);
  }
}
