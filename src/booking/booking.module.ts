import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';
import { CatalogModule } from '../catalog/catalog.module';
import { PricingModule } from '../pricing/pricing.module';
import { BookingEntity } from './entities/booking.entity';
import { BookingQuoteEntity } from './entities/booking-quote.entity';
import { BookingStatusHistoryEntity } from './entities/booking-status-history.entity';
import { BookingCompatibilityService } from './services/booking-compatibility.service';
import { BookingQuoteService } from './services/booking-quote.service';
import { BookingService } from './services/booking.service';
import { BookingTransitionService } from './services/booking-transition.service';
import { BookingStateMachine } from './state/booking-state-machine';
import { GeocodingService } from './services/geocoding.service';
import { DistanceService } from './services/distance.service';
import { BookingController } from './controllers/booking.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([BookingEntity, BookingQuoteEntity, BookingStatusHistoryEntity]),
    AuthModule,
    AuditModule,
    CatalogModule,
    PricingModule,
  ],
  controllers: [BookingController],
  providers: [
    BookingCompatibilityService,
    BookingQuoteService,
    BookingService,
    BookingTransitionService,
    BookingStateMachine,
    GeocodingService,
    DistanceService,
  ],
  exports: [
    BookingService,
    BookingTransitionService,
    BookingStateMachine,
    BookingCompatibilityService,
  ],
})
export class BookingModule {}
