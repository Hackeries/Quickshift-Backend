import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { BookingModule } from '../booking/booking.module';
import { ComplianceModule } from '../compliance/compliance.module';
import { BookingEntity } from '../booking/entities/booking.entity';
import { RedisConfig } from '../config/configuration';
import { DriverProfileEntity } from './entities/driver-profile.entity';
import { DispatchOfferEntity } from './entities/dispatch-offer.entity';
import { DriverService } from './services/driver.service';
import { DispatchService } from './services/dispatch.service';
import { DispatchListener } from './services/dispatch.listener';
import { DispatchGateway } from './gateway/dispatch.gateway';
import { DispatchProcessor } from './queue/dispatch.processor';
import { DISPATCH_QUEUE } from './queue/dispatch.queue';
import { DriverController } from './controllers/driver.controller';
import { DispatchController } from './controllers/dispatch.controller';
import { DriverBookingController } from './controllers/driver-booking.controller';
import { FleetController } from './controllers/fleet.controller';
import { DriverBookingService } from './services/driver-booking.service';
import { FleetService } from './services/fleet.service';
import { DriverVehicleEntity } from './entities/driver-vehicle.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      DriverProfileEntity,
      DispatchOfferEntity,
      BookingEntity,
      DriverVehicleEntity,
    ]),
    // BullMQ shares the app's Redis. registerQueueAsync avoids a second global config.
    BullModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const redis = config.getOrThrow<RedisConfig>('redis');
        return { connection: { host: redis.host, port: redis.port, password: redis.password } };
      },
    }),
    BullModule.registerQueue({ name: DISPATCH_QUEUE }),
    AuthModule, // guards + TokenService (gateway handshake)
    BookingModule, // BookingTransitionService
    ComplianceModule, // dispatch compliance gate (permit + e-way)
  ],
  controllers: [DriverController, DispatchController, DriverBookingController, FleetController],
  providers: [
    DriverService,
    DispatchService,
    DispatchListener,
    DispatchGateway,
    DispatchProcessor,
    DriverBookingService,
    FleetService,
  ],
  exports: [DriverService, DispatchService],
})
export class DispatchModule {}
