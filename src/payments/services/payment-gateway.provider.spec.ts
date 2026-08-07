import { PaymentGatewayProvider } from './payment-gateway.provider';
import { createHmac } from 'crypto';

/* eslint-disable @typescript-eslint/no-explicit-any -- ConfigService stub */

function provider(mode: 'test' | 'live', secret = ''): PaymentGatewayProvider {
  const config = {
    get: (key: string) => {
      if (key === 'payments.webhookSecret') return secret;
      if (key === 'payments.mode') return mode;
      return undefined;
    },
  } as any;
  return new PaymentGatewayProvider(config);
}

const sign = (body: string, secret: string) =>
  createHmac('sha256', secret).update(body).digest('hex');

describe('PaymentGatewayProvider.verifyWebhookSignature', () => {
  const body = JSON.stringify({ event: 'payment.captured', payload: { orderId: 'order_1' } });

  it('accepts a correctly-signed body', () => {
    const secret = 'a-strong-webhook-secret';
    const p = provider('live', secret);
    expect(p.verifyWebhookSignature(body, sign(body, secret))).toBe(true);
  });

  it('rejects a tampered body', () => {
    const secret = 'a-strong-webhook-secret';
    const p = provider('live', secret);
    const goodSig = sign(body, secret);
    const tampered = body.replace('order_1', 'order_HACKED');
    expect(p.verifyWebhookSignature(tampered, goodSig)).toBe(false);
  });

  it('rejects a signature made with the wrong secret', () => {
    const p = provider('live', 'the-real-secret');
    expect(p.verifyWebhookSignature(body, sign(body, 'attacker-secret'))).toBe(false);
  });

  it('rejects a garbage signature without throwing', () => {
    const p = provider('live', 'the-real-secret');
    expect(p.verifyWebhookSignature(body, 'not-hex-!!')).toBe(false);
  });

  it('in live mode with NO secret configured, refuses (fails closed)', () => {
    const p = provider('live', '');
    expect(p.verifyWebhookSignature(body, 'anything')).toBe(false);
  });

  it('in test mode with no secret, accepts (dev convenience)', () => {
    const p = provider('test', '');
    expect(p.verifyWebhookSignature(body, 'anything')).toBe(true);
  });
});
