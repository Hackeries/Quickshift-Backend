import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { BookingEntity } from '../booking/entities/booking.entity';
import { SettlementEntity } from '../settlement/entities/settlement.entity';
import { DriverProfileEntity } from '../dispatch/entities/driver-profile.entity';
import { ClaimEntity } from '../claims/entities/claim.entity';
import { AnalyticsService } from './services/analytics.service';
import { AnalyticsAdminController } from './controllers/analytics.admin.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([BookingEntity, SettlementEntity, DriverProfileEntity, ClaimEntity]),
    AuthModule,
  ],
  controllers: [AnalyticsAdminController],
  providers: [AnalyticsService],
  exports: [AnalyticsService],
})
export class AnalyticsModule {}
