import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';
import { CatalogModule } from '../catalog/catalog.module';
import { BookingModule } from '../booking/booking.module';
import { BookingEntity } from '../booking/entities/booking.entity';
import { MaterialEntity } from '../catalog/entities/material.entity';
import { EwayBillEntity } from './entities/eway-bill.entity';
import { InvoiceEntity } from './entities/invoice.entity';
import { InvoiceCounterEntity } from './entities/invoice-counter.entity';
import { ComplianceService } from './services/compliance.service';
import { InvoiceService } from './services/invoice.service';
import { InvoiceListener } from './services/invoice.listener';
import { ComplianceController } from './controllers/compliance.controller';
import { ComplianceAdminController } from './controllers/compliance.admin.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      EwayBillEntity,
      InvoiceEntity,
      InvoiceCounterEntity,
      BookingEntity,
      MaterialEntity,
    ]),
    AuthModule, // guards
    AuditModule, // audit
    CatalogModule, // CompanySettingsService
    BookingModule, // BookingService (ownership-scoped reads)
  ],
  controllers: [ComplianceController, ComplianceAdminController],
  providers: [ComplianceService, InvoiceService, InvoiceListener],
  exports: [ComplianceService, InvoiceService],
})
export class ComplianceModule {}
