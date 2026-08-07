import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { BookingEntity } from '../booking/entities/booking.entity';
import { DeviceTokenEntity } from './entities/device-token.entity';
import { PushProvider } from './services/push.provider';
import { NotificationService } from './services/notification.service';
import { NotificationListener } from './services/notification.listener';
import { DeviceController } from './controllers/device.controller';

@Module({
  imports: [TypeOrmModule.forFeature([DeviceTokenEntity, BookingEntity]), AuthModule],
  controllers: [DeviceController],
  providers: [PushProvider, NotificationService, NotificationListener],
  exports: [NotificationService],
})
export class NotificationsModule {}
