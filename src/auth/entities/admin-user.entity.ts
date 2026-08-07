import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../common/database/base.entity';
import { AccountStatus, AdminRole } from '../../common/auth/auth.constants';

/**
 * Admin user — Super Admin, Ops/Support, or Finance. Email/password auth (argon2id hash).
 * No self-registration; admins are created by a Super Admin (audited).
 */
@Entity({ name: 'admin_users' })
export class AdminUserEntity extends BaseEntity {
  @Index('uq_admin_users_email', { unique: true })
  @Column({ type: 'varchar', length: 255 })
  email!: string;

  @Column({ name: 'password_hash', type: 'varchar', length: 255 })
  passwordHash!: string;

  @Column({ type: 'enum', enum: AdminRole })
  role!: AdminRole;

  @Column({ type: 'enum', enum: AccountStatus, default: AccountStatus.ACTIVE })
  status!: AccountStatus;

  /** Forces a password change at next login (e.g. bootstrap admin, admin-created accounts). */
  @Column({ name: 'must_change_password', type: 'boolean', default: false })
  mustChangePassword!: boolean;

  @Column({ name: 'last_login_at', type: 'timestamptz', nullable: true })
  lastLoginAt!: Date | null;
}
