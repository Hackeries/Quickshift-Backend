import { MigrationInterface, QueryRunner } from 'typeorm';
import { hash as argonHash } from '@node-rs/argon2';

/**
 * Seeds a single bootstrap Super Admin so a fresh deployment isn't locked out — created
 * only if no super admin already exists (idempotent, safe to re-run). Credentials come
 * from BOOTSTRAP_ADMIN_EMAIL / BOOTSTRAP_ADMIN_PASSWORD (required in production; dev
 * defaults otherwise). The account is flagged must_change_password.
 */
export class SeedBootstrapAdmin1700000000003 implements MigrationInterface {
  name = 'SeedBootstrapAdmin1700000000003';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const existing: Array<{ count: string }> = await queryRunner.query(
      `SELECT COUNT(*)::text AS count FROM admin_users WHERE role = 'super_admin'`,
    );
    if (existing?.[0] && parseInt(existing[0].count, 10) > 0) {
      return; // a super admin already exists — do nothing
    }

    const email = (process.env.BOOTSTRAP_ADMIN_EMAIL ?? 'admin@quickshift.local').toLowerCase();
    const password = process.env.BOOTSTRAP_ADMIN_PASSWORD ?? 'ChangeMe!Bootstrap1';
    const passwordHash = await argonHash(password);

    await queryRunner.query(
      `INSERT INTO admin_users (email, password_hash, role, status, must_change_password)
       VALUES ($1, $2, 'super_admin', 'active', true)
       ON CONFLICT (email) DO NOTHING`,
      [email, passwordHash],
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const email = (process.env.BOOTSTRAP_ADMIN_EMAIL ?? 'admin@quickshift.local').toLowerCase();
    await queryRunner.query(`DELETE FROM admin_users WHERE email = $1 AND role = 'super_admin'`, [
      email,
    ]);
  }
}
