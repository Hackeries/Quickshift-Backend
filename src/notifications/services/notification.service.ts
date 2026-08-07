import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DeviceTokenEntity } from '../entities/device-token.entity';
import { DevicePlatform } from '../notifications.enums';
import { PushProvider } from './push.provider';

@Injectable()
export class NotificationService {
  constructor(
    @InjectRepository(DeviceTokenEntity) private readonly devices: Repository<DeviceTokenEntity>,
    private readonly push: PushProvider,
  ) {}

  /** Register (or reactivate) a device token for a user. Idempotent on the token. */
  async register(
    userId: string,
    platform: DevicePlatform,
    token: string,
  ): Promise<DeviceTokenEntity> {
    let row = await this.devices.findOne({ where: { token } });
    if (row) {
      row.userId = userId;
      row.platform = platform;
      row.isActive = true;
    } else {
      row = this.devices.create({ userId, platform, token, isActive: true });
    }
    return this.devices.save(row);
  }

  async unregister(token: string): Promise<{ deleted: true }> {
    await this.devices.softDelete({ token });
    return { deleted: true };
  }

  /** Send a notification to all of a user's active devices. */
  async notifyUser(
    userId: string,
    title: string,
    body: string,
    data?: Record<string, string>,
  ): Promise<void> {
    const tokens = await this.devices.find({ where: { userId, isActive: true } });
    await Promise.all(tokens.map((t) => this.push.send({ token: t.token, title, body, data })));
  }
}
