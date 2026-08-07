import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';
import { PricingVersionEntity } from './entities/pricing-version.entity';
import { VehicleRateEntity } from './entities/vehicle-rate.entity';
import { CommissionRuleEntity } from './entities/commission-rule.entity';
import { CouponEntity } from './entities/coupon.entity';
import { FareEngine } from './services/fare-engine.service';
import { PricingService } from './services/pricing.service';
import { CommissionService } from './services/commission.service';
import { CouponService } from './services/coupon.service';
import { QuoteService } from './services/quote.service';
import { PricingAdminController } from './controllers/pricing.admin.controller';
import { CommissionAdminController } from './controllers/commission.admin.controller';
import { CouponsAdminController } from './controllers/coupons.admin.controller';
import { QuotePublicController } from './controllers/quote.public.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      PricingVersionEntity,
      VehicleRateEntity,
      CommissionRuleEntity,
      CouponEntity,
    ]),
    AuthModule,
    AuditModule,
  ],
  controllers: [
    PricingAdminController,
    CommissionAdminController,
    CouponsAdminController,
    QuotePublicController,
  ],
  providers: [FareEngine, PricingService, CommissionService, CouponService, QuoteService],
  exports: [FareEngine, PricingService, CommissionService, CouponService, QuoteService],
})
export class PricingModule {}
