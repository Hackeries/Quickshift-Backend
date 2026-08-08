import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';
import { CatalogModule } from '../catalog/catalog.module';
import { PricingModule } from '../pricing/pricing.module';
import { BookingEntity } from './entities/booking.entity';
import { BookingQuoteEntity } from './entities/booking-quote.entity';
import { BookingStatusHistoryEntity } from './entities/booking-status-history.entity';
import { UserEntity } from '../auth/entities/user.entity';
import { DriverProfileEntity } from '../dispatch/entities/driver-profile.entity';
import { AdminBookingReadService } from './services/admin-booking-read.service';
import { AdminBookingWriteService } from './services/admin-booking-write.service';
import { AdminBookingController } from './controllers/admin-booking.controller';
import { PaymentsModule } from '../payments/payments.module';
import { BookingOtpEntity } from './entities/booking-otp.entity';
import { BookingCompatibilityService } from './services/booking-compatibility.service';
import { BookingQuoteService } from './services/booking-quote.service';
import { BookingService } from './services/booking.service';
import { BookingTransitionService } from './services/booking-transition.service';
import { BookingOtpService } from './services/booking-otp.service';
import { BookingOtpListener } from './services/booking-otp.listener';
import { CancellationPolicyService } from './services/cancellation-policy.service';
import { BookingStateMachine } from './state/booking-state-machine';
import { GeocodingService } from './services/geocoding.service';
import { DistanceService } from './services/distance.service';
import { BookingController } from './controllers/booking.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      BookingEntity,
      BookingQuoteEntity,
      BookingStatusHistoryEntity,
      BookingOtpEntity,
      UserEntity,
      DriverProfileEntity,
    ]),
    AuthModule,
    AuditModule,
    CatalogModule,
    PricingModule,
    PaymentsModule,
  ],
  controllers: [BookingController, AdminBookingController],
  providers: [
    BookingCompatibilityService,
    BookingQuoteService,
    BookingService,
    BookingTransitionService,
    BookingOtpService,
    BookingOtpListener,
    CancellationPolicyService,
    BookingStateMachine,
    GeocodingService,
    DistanceService,
    AdminBookingReadService,
    AdminBookingWriteService,
  ],
  exports: [
    BookingService,
    BookingTransitionService,
    BookingStateMachine,
    BookingCompatibilityService,
    BookingOtpService,
  ],
})
export class BookingModule {}
