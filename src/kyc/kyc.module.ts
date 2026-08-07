import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';
import { DispatchModule } from '../dispatch/dispatch.module';
import { KycDocumentTypeEntity } from '../catalog/entities/kyc-document-type.entity';
import { DriverProfileEntity } from '../dispatch/entities/driver-profile.entity';
import { DriverKycDocumentEntity } from './entities/driver-kyc-document.entity';
import { KycService } from './services/kyc.service';
import { KycExpiryJob } from './services/kyc-expiry.job';
import { KycController } from './controllers/kyc.controller';
import { KycAdminController } from './controllers/kyc.admin.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([DriverKycDocumentEntity, KycDocumentTypeEntity, DriverProfileEntity]),
    AuthModule,
    AuditModule,
    DispatchModule, // DriverService
  ],
  controllers: [KycController, KycAdminController],
  providers: [KycService, KycExpiryJob],
  exports: [KycService],
})
export class KycModule {}
