import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';
import { CatalogModule } from '../catalog/catalog.module';
import { PricingModule } from '../pricing/pricing.module';
import { BookingModule } from '../booking/booking.module';
import { ServiceCategoryEntity } from '../catalog/entities/service-category.entity';
import { QuotationRequestEntity } from './entities/quotation-request.entity';
import { QuotationService } from './services/quotation.service';
import { QuotationController } from './controllers/quotation.controller';
import { QuotationAdminController } from './controllers/quotation.admin.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([QuotationRequestEntity, ServiceCategoryEntity]),
    AuthModule,
    AuditModule,
    CatalogModule,
    PricingModule, // CommissionService
    BookingModule, // BookingService.createFromQuotation
  ],
  controllers: [QuotationController, QuotationAdminController],
  providers: [QuotationService],
  exports: [QuotationService],
})
export class QuotationModule {}
