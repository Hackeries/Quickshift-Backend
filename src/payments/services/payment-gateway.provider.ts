import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual, randomBytes } from 'crypto';

export interface GatewayOrder {
  gatewayOrderId: string;
  amountPaise: number;
  currency: string;
}

export interface GatewayRefund {
  gatewayRefundId: string;
}

export interface GatewayPayout {
  gatewayPayoutId: string;
  status: 'processing' | 'paid' | 'failed';
}

/**
 * Payment gateway seam (Razorpay-shaped). Order creation, refunds, and payouts are stubbed for
 * local/dev (deterministic fake IDs) — wiring the real SDK is a single-file change. Webhook
 * SIGNATURE VERIFICATION is implemented for real (HMAC-SHA256), because it is provider-agnostic
 * and must never be a stub: it is the security boundary for money-moving callbacks.
 */
@Injectable()
export class PaymentGatewayProvider {
  private readonly logger = new Logger(PaymentGatewayProvider.name);
  private readonly webhookSecret: string;
  private readonly live: boolean;

  constructor(config: ConfigService) {
    this.webhookSecret = config.get<string>('payments.webhookSecret') ?? '';
    this.live = config.get<string>('payments.mode') === 'live';
  }

  async createOrder(amountPaise: number, currency: string, receipt: string): Promise<GatewayOrder> {
    if (this.live) {
      // TODO: call the real gateway SDK here (razorpay.orders.create). Left as a seam.
      this.logger.warn(
        `Payment gateway in live mode but no SDK wired — stub order for ${receipt}.`,
      );
    }
    return { gatewayOrderId: `order_${randomBytes(10).toString('hex')}`, amountPaise, currency };
  }

  async refund(gatewayPaymentId: string, amountPaise: number): Promise<GatewayRefund> {
    if (this.live) {
      this.logger.warn(
        `Live refund of ${amountPaise}p for ${gatewayPaymentId} requested but no SDK wired — stub.`,
      );
    }
    return { gatewayRefundId: `rfnd_${randomBytes(10).toString('hex')}` };
  }

  async payout(accountRef: string, amountPaise: number): Promise<GatewayPayout> {
    if (this.live) {
      this.logger.warn(
        `Live payout of ${amountPaise}p to ${accountRef} requested but no SDK wired — stub.`,
      );
    }
    return { gatewayPayoutId: `pout_${randomBytes(10).toString('hex')}`, status: 'processing' };
  }

  /**
   * Verify a webhook signature (HMAC-SHA256 of the raw body with the webhook secret), in
   * constant time. This is real — it's how we trust that a "payment captured" callback actually
   * came from the gateway and not an attacker.
   */
  verifyWebhookSignature(rawBody: string, signature: string): boolean {
    if (!this.webhookSecret) {
      // No secret configured (dev). Accept, but never in live mode.
      return !this.live;
    }
    const expected = createHmac('sha256', this.webhookSecret).update(rawBody).digest('hex');
    try {
      const a = Buffer.from(expected);
      const b = Buffer.from(signature);
      return a.length === b.length && timingSafeEqual(a, b);
    } catch {
      return false;
    }
  }
}
