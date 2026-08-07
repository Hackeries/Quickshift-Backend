import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';
import { CatalogModule } from '../catalog/catalog.module';
import { DispatchModule } from '../dispatch/dispatch.module';
import { BookingEntity } from '../booking/entities/booking.entity';
import { DriverWalletEntity } from './entities/driver-wallet.entity';
import { WalletLedgerEntryEntity } from './entities/wallet-ledger-entry.entity';
import { SettlementEntity } from './entities/settlement.entity';
import { PayoutEntity } from './entities/payout.entity';
import { SettlementCalculator } from './services/settlement-calculator.service';
import { WalletService } from './services/wallet.service';
import { SettlementService } from './services/settlement.service';
import { PayoutService } from './services/payout.service';
import { SettlementListener } from './services/settlement.listener';
import { CancellationFeeListener } from './services/cancellation-fee.listener';
import { ReconciliationJob } from './services/reconciliation.job';
import { DriverWalletController } from './controllers/driver-wallet.controller';
import { SettlementAdminController } from './controllers/settlement.admin.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      DriverWalletEntity,
      WalletLedgerEntryEntity,
      SettlementEntity,
      PayoutEntity,
      BookingEntity,
    ]),
    AuthModule, // guards
    AuditModule, // audit
    CatalogModule, // CompanySettingsService (TDS rate)
    DispatchModule, // DriverService (resolve driver by user)
  ],
  controllers: [DriverWalletController, SettlementAdminController],
  providers: [
    SettlementCalculator,
    WalletService,
    SettlementService,
    PayoutService,
    SettlementListener,
    CancellationFeeListener,
    ReconciliationJob,
  ],
  exports: [SettlementService, WalletService, ReconciliationJob],
})
export class SettlementModule {}
