import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditLogEntity } from './audit-log.entity';
import { AuditService } from './audit.service';

/**
 * Provides append-only audit logging. Controller-free (the read endpoint lives in
 * AdminModule) so this module has no dependency on AuthModule — keeping AuthModule ->
 * AuditModule a one-way edge with no cycle.
 */
@Module({
  imports: [TypeOrmModule.forFeature([AuditLogEntity])],
  providers: [AuditService],
  exports: [AuditService],
})
export class AuditModule {}
