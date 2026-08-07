import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { CatalogModule } from '../catalog/catalog.module';
import { PricingModule } from '../pricing/pricing.module';
import { BookingEntity } from './entities/booking.entity';
import { BookingQuoteEntity } from './entities/booking-quote.entity';
import { BookingCompatibilityService } from './services/booking-compatibility.service';
import { BookingQuoteService } from './services/booking-quote.service';
import { BookingService } from './services/booking.service';
import { GeocodingService } from './services/geocoding.service';
import { DistanceService } from './services/distance.service';
import { BookingController } from './controllers/booking.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([BookingEntity, BookingQuoteEntity]),
    AuthModule, // guards
    CatalogModule, // material/vehicle services + CompatibilityService
    PricingModule, // QuoteService + PricingService
  ],
  controllers: [BookingController],
  providers: [
    BookingCompatibilityService,
    BookingQuoteService,
    BookingService,
    GeocodingService,
    DistanceService,
  ],
  exports: [BookingService, BookingCompatibilityService],
})
export class BookingModule {}
