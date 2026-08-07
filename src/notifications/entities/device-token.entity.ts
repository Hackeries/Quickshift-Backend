import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../common/database/base.entity';
import { DevicePlatform } from '../notifications.enums';

/** A registered push token for a user's device (FCM/APNs). Unique per token. */
@Entity({ name: 'device_tokens' })
export class DeviceTokenEntity extends BaseEntity {
  @Index('ix_device_tokens_user', ['userId'])
  @Column({ name: 'user_id', type: 'uuid' })
  userId!: string;

  @Column({ type: 'varchar', length: 16 })
  platform!: DevicePlatform;

  @Index('uq_device_tokens_token', { unique: true })
  @Column({ type: 'varchar', length: 512 })
  token!: string;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive!: boolean;
}
