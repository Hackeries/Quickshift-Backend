import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../common/database/base.entity';
import { AccountStatus, AppRole } from '../../common/auth/auth.constants';

/**
 * App user — a Customer or a Driver. Identified by phone (one phone = one user = one role
 * for MVP). `firebaseUid` links to the identity provider that verified the phone.
 */
@Entity({ name: 'users' })
export class UserEntity extends BaseEntity {
  @Index('uq_users_phone', { unique: true })
  @Column({ type: 'varchar', length: 20 })
  phone!: string; // E.164, e.g. +919999999999

  @Column({ type: 'enum', enum: AppRole })
  role!: AppRole;

  @Column({ type: 'enum', enum: AccountStatus, default: AccountStatus.ACTIVE })
  status!: AccountStatus;

  @Index('uq_users_provider_uid', { unique: true })
  @Column({ name: 'provider_uid', type: 'varchar', length: 255 })
  providerUid!: string;

  @Column({ name: 'last_login_at', type: 'timestamptz', nullable: true })
  lastLoginAt!: Date | null;
}
