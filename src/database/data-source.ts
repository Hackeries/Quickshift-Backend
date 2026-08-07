import { config as loadEnv } from 'dotenv';
import { DataSource, DataSourceOptions } from 'typeorm';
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

// Load .env for the standalone migration CLI (the Nest app loads env via ConfigModule).
loadEnv();

const toBool = (v: string | undefined): boolean => v === 'true';

/**
 * Single source of truth for TypeORM configuration, shared by:
 *   - the Nest app (imported in DatabaseModule), and
 *   - the TypeORM CLI for migrations (`npm run migration:run`).
 *
 * `synchronize` is hard-wired to false everywhere — schema changes only ever go through
 * explicit, reviewed migrations. There is intentionally no auto-sync path, even in dev.
 */
export const dataSourceOptions: DataSourceOptions = {
  type: 'postgres',
  host: process.env.DB_HOST ?? 'localhost',
  port: parseInt(process.env.DB_PORT ?? '5432', 10),
  username: process.env.DB_USERNAME ?? 'quickshift',
  password: process.env.DB_PASSWORD ?? 'quickshift',
  database: process.env.DB_NAME ?? 'quickshift',
  ssl: toBool(process.env.DB_SSL) ? { rejectUnauthorized: false } : false,
  logging: toBool(process.env.DB_LOGGING),
  synchronize: false,
  // Entities are registered explicitly (no glob) so the build output and ts-node CLI
  // resolve them identically. New entities are appended here as milestones add them.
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
  migrations: [__dirname + '/migrations/*.{ts,js}'],
  migrationsTableName: 'typeorm_migrations',
};

const dataSource = new DataSource(dataSourceOptions);
export default dataSource;
