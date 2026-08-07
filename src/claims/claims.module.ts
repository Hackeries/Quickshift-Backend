import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';
import { SettlementModule } from '../settlement/settlement.module';
import { BookingEntity } from '../booking/entities/booking.entity';
import { ClaimEntity } from './entities/claim.entity';
import { ClaimService } from './services/claim.service';
import { ClaimsController } from './controllers/claims.controller';
import { ClaimsAdminController } from './controllers/claims.admin.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([ClaimEntity, BookingEntity]),
    AuthModule, // guards
    AuditModule, // audit
    SettlementModule, // WalletService (charge driver on resolution)
  ],
  controllers: [ClaimsController, ClaimsAdminController],
  providers: [ClaimService],
  exports: [ClaimService],
})
export class ClaimsModule {}
