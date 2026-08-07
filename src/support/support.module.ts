import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';
import { SupportTicketEntity } from './entities/support-ticket.entity';
import { SupportMessageEntity } from './entities/support-message.entity';
import { SupportService } from './services/support.service';
import { SupportController } from './controllers/support.controller';
import { SupportAdminController } from './controllers/support.admin.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([SupportTicketEntity, SupportMessageEntity]),
    AuthModule,
    AuditModule,
  ],
  controllers: [SupportController, SupportAdminController],
  providers: [SupportService],
  exports: [SupportService],
})
export class SupportModule {}
