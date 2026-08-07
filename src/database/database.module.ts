import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BaseEntity } from '../common/database/base.entity';
import { IdempotencyKeyEntity } from '../common/idempotency/idempotency-key.entity';
import { UserEntity } from '../auth/entities/user.entity';
import { AdminUserEntity } from '../auth/entities/admin-user.entity';
import { RefreshTokenEntity } from '../auth/entities/refresh-token.entity';
import { AuditLogEntity } from '../audit/audit-log.entity';
import { ServiceCategoryEntity } from '../catalog/entities/service-category.entity';
import { VehicleTypeEntity } from '../catalog/entities/vehicle-type.entity';
import { MaterialEntity } from '../catalog/entities/material.entity';
import { KycDocumentTypeEntity } from '../catalog/entities/kyc-document-type.entity';
import { ServiceCityEntity } from '../catalog/entities/service-city.entity';
import { CompanySettingsEntity } from '../catalog/entities/company-settings.entity';
import { PricingVersionEntity } from '../pricing/entities/pricing-version.entity';
import { VehicleRateEntity } from '../pricing/entities/vehicle-rate.entity';
import { CommissionRuleEntity } from '../pricing/entities/commission-rule.entity';
import { CouponEntity } from '../pricing/entities/coupon.entity';
import { BookingEntity } from '../booking/entities/booking.entity';
import { BookingQuoteEntity } from '../booking/entities/booking-quote.entity';
import { BookingStatusHistoryEntity } from '../booking/entities/booking-status-history.entity';
import { BookingOtpEntity } from '../booking/entities/booking-otp.entity';
import { ClaimEntity } from '../claims/entities/claim.entity';
import { EwayBillEntity } from '../compliance/entities/eway-bill.entity';
import { InvoiceEntity } from '../compliance/entities/invoice.entity';
import { InvoiceCounterEntity } from '../compliance/entities/invoice-counter.entity';
import { QuotationRequestEntity } from '../quotation/entities/quotation-request.entity';
import { RatingEntity } from '../ratings/entities/rating.entity';
import { DriverVehicleEntity } from '../dispatch/entities/driver-vehicle.entity';
import { DeviceTokenEntity } from '../notifications/entities/device-token.entity';
import { SupportTicketEntity } from '../support/entities/support-ticket.entity';
import { SupportMessageEntity } from '../support/entities/support-message.entity';
import { DriverKycDocumentEntity } from '../kyc/entities/driver-kyc-document.entity';
import { PaymentOrderEntity } from '../payments/entities/payment-order.entity';
import { RefundEntity } from '../payments/entities/refund.entity';
import { DriverProfileEntity } from '../dispatch/entities/driver-profile.entity';
import { DispatchOfferEntity } from '../dispatch/entities/dispatch-offer.entity';
import { DriverWalletEntity } from '../settlement/entities/driver-wallet.entity';
import { WalletLedgerEntryEntity } from '../settlement/entities/wallet-ledger-entry.entity';
import { SettlementEntity } from '../settlement/entities/settlement.entity';
import { PayoutEntity } from '../settlement/entities/payout.entity';
import { DatabaseConfig } from '../config/configuration';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const db = config.getOrThrow<DatabaseConfig>('database');
        return {
          type: 'postgres',
          host: db.host,
          port: db.port,
          username: db.username,
          password: db.password,
          database: db.database,
          ssl: db.ssl ? { rejectUnauthorized: false } : false,
          logging: db.logging,
          synchronize: false, // never — migrations only
          autoLoadEntities: false,
          entities: [
            BaseEntity,
            IdempotencyKeyEntity,
            UserEntity,
            AdminUserEntity,
            RefreshTokenEntity,
            AuditLogEntity,
            ServiceCategoryEntity,
            VehicleTypeEntity,
            MaterialEntity,
            KycDocumentTypeEntity,
            ServiceCityEntity,
            CompanySettingsEntity,
            PricingVersionEntity,
            VehicleRateEntity,
            CommissionRuleEntity,
            CouponEntity,
            BookingEntity,
            BookingQuoteEntity,
            BookingStatusHistoryEntity,
            BookingOtpEntity,
            ClaimEntity,
            EwayBillEntity,
            InvoiceEntity,
            InvoiceCounterEntity,
            QuotationRequestEntity,
            RatingEntity,
            DriverVehicleEntity,
            DeviceTokenEntity,
            SupportTicketEntity,
            SupportMessageEntity,
            DriverKycDocumentEntity,
            PaymentOrderEntity,
            RefundEntity,
            DriverProfileEntity,
            DispatchOfferEntity,
            DriverWalletEntity,
            WalletLedgerEntryEntity,
            SettlementEntity,
            PayoutEntity,
          ],
          migrationsRun: false, // migrations are run explicitly via the CLI
        };
      },
    }),
  ],
})
export class DatabaseModule {}
