import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { DispatchModule } from '../dispatch/dispatch.module';
import { BookingEntity } from '../booking/entities/booking.entity';
import { DriverProfileEntity } from '../dispatch/entities/driver-profile.entity';
import { RatingEntity } from './entities/rating.entity';
import { RatingService } from './services/rating.service';
import { RatingController } from './controllers/rating.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([RatingEntity, BookingEntity, DriverProfileEntity]),
    AuthModule,
    DispatchModule, // DriverService
  ],
  controllers: [RatingController],
  providers: [RatingService],
  exports: [RatingService],
})
export class RatingsModule {}
