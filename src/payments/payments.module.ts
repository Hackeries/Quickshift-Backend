import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';
import { BookingEntity } from '../booking/entities/booking.entity';
import { PaymentOrderEntity } from './entities/payment-order.entity';
import { RefundEntity } from './entities/refund.entity';
import { PaymentGatewayProvider } from './services/payment-gateway.provider';
import { PaymentService } from './services/payment.service';
import { RefundListener } from './services/refund.listener';
import { PaymentController } from './controllers/payment.controller';
import { PaymentWebhookController } from './controllers/payment-webhook.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([PaymentOrderEntity, RefundEntity, BookingEntity]),
    AuthModule,
    AuditModule,
  ],
  controllers: [PaymentController, PaymentWebhookController],
  providers: [PaymentGatewayProvider, PaymentService, RefundListener],
  exports: [PaymentService, PaymentGatewayProvider],
})
export class PaymentsModule {}
