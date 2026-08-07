import { ApiProperty } from '@nestjs/swagger';

/** Loosely-typed webhook envelope — the raw body is what's signature-verified, not this shape. */
export class PaymentWebhookDto {
  @ApiProperty({ description: 'Gateway event type, e.g. payment.captured.' })
  event!: string;

  @ApiProperty({ description: 'Gateway payload (order id, payment id, etc).' })
  payload!: Record<string, unknown>;
}
