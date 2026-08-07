import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';
import { AdminUsersController } from './admin-users.controller';
import { AdminUsersService } from './admin-users.service';
import { AuditController } from '../audit/audit.controller';

/**
 * Admin-facing management endpoints. Imports AuthModule (for the JWT + Roles guards) and
 * AuditModule (for AuditService). All routes here are Super Admin only.
 */
@Module({
  imports: [AuthModule, AuditModule],
  controllers: [AdminUsersController, AuditController],
  providers: [AdminUsersService],
})
export class AdminModule {}
