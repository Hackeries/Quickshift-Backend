import { Body, Controller, Headers, Post, Req } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RawBodyRequest } from '@nestjs/common';
import { Request } from 'express';
import { Public } from '../../common/auth/auth.decorators';
import { AppException } from '../../common/errors/app-exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { PaymentGatewayProvider } from '../services/payment-gateway.provider';
import { PaymentService } from '../services/payment.service';
import { PaymentWebhookDto } from '../dto/webhook.dto';

/**
 * Gateway webhook. PUBLIC but authenticated by HMAC signature over the RAW body — never trust
 * the parsed JSON for auth. Idempotent: a repeated capture event is a no-op downstream.
 */
@ApiTags('payments: webhook')
@Controller('payments/webhook')
export class PaymentWebhookController {
  constructor(
    private readonly gateway: PaymentGatewayProvider,
    private readonly payments: PaymentService,
  ) {}

  @Post()
  @Public()
  @ApiOperation({ summary: 'Gateway payment webhook (HMAC-verified).' })
  async handle(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-webhook-signature') signature: string,
    @Body() body: PaymentWebhookDto,
  ) {
    const raw = req.rawBody?.toString('utf8') ?? '';
    if (!this.gateway.verifyWebhookSignature(raw, signature ?? '')) {
      throw new AppException(ErrorCode.PAYMENT_SIGNATURE_INVALID, {
        message: 'Invalid webhook signature.',
      });
    }

    // Normalise the two fields we care about from the provider payload.
    const payload = (body.payload ?? {}) as Record<string, string>;
    const gatewayOrderId = payload.orderId ?? payload.order_id ?? '';
    const gatewayPaymentId = payload.paymentId ?? payload.payment_id ?? '';

    if (body.event === 'payment.captured' && gatewayOrderId) {
      await this.payments.markCaptured(gatewayOrderId, gatewayPaymentId);
    }
    return { received: true };
  }
}
