import { ValidationPipe, VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/errors/all-exceptions.filter';

/**
 * Verification, cancellation & claims e2e. Requires Postgres + PostGIS + Redis + migrations.
 * Proves: delivery is blocked without the correct drop OTP and succeeds with it; a
 * post-assignment cancellation applies the configured fee to the driver's ledger; and a claim
 * is capped at the declared goods value, reviewable and resolvable.
 */
describe('Verification, cancellation & claims (e2e)', () => {
  let app: NestExpressApplication;
  const http = () => app.getHttpServer();
  const adminEmail = process.env.BOOTSTRAP_ADMIN_EMAIL ?? 'admin@quickshift.local';
  const adminPass = process.env.BOOTSTRAP_ADMIN_PASSWORD ?? 'ChangeMe!Bootstrap1';

  let adminToken: string;
  let customerToken: string;
  let driverToken: string;
  let cementId: string;

  const loc = (over: Record<string, unknown> = {}) => ({
    lat: 28.6139,
    lng: 77.209,
    address: 'CP',
    state: 'Delhi',
    city: 'New Delhi',
    pincode: '110001',
    contactName: 'T',
    contactPhone: '+919999999999',
    ...over,
  });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    app.setGlobalPrefix('api');
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();

    adminToken = (
      await request(http())
        .post('/api/v1/auth/admin/login')
        .send({ email: adminEmail, password: adminPass })
    ).body.accessToken;

    // Disable pickup OTP for simpler flow; leave drop OTP (always required).
    await request(http())
      .put('/api/v1/admin/company-settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ pickupOtpRequired: false, tdsRatePct: 0 });

    const draft = await request(http())
      .post('/api/v1/admin/pricing/versions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ notes: 'm9-e2e' });
    await request(http())
      .put(`/api/v1/admin/pricing/versions/${draft.body.id}/rates`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        rates: [
          {
            vehicleTypeCode: 'truck_14ft',
            baseFare: 100,
            includedKm: 2,
            perKmSlabs: [{ uptoKm: null, perKm: 10 }],
          },
        ],
      });
    await request(http())
      .post(`/api/v1/admin/pricing/versions/${draft.body.id}/publish`)
      .set('Authorization', `Bearer ${adminToken}`);

    customerToken = (
      await request(http())
        .post('/api/v1/auth/app/login')
        .send({ identityToken: `dev:+9198${Date.now().toString().slice(-8)}`, role: 'customer' })
    ).body.accessToken;
    driverToken = (
      await request(http())
        .post('/api/v1/auth/app/login')
        .send({ identityToken: `dev:+9177${Date.now().toString().slice(-8)}`, role: 'driver' })
    ).body.accessToken;

    await request(http())
      .post('/api/v1/drivers/me')
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ displayName: 'Ravi', vehicleTypeCode: 'truck_14ft' });
    await request(http())
      .patch('/api/v1/drivers/me/availability')
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ availability: 'available' });
    await request(http())
      .post('/api/v1/drivers/me/location')
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ lat: 28.6145, lng: 77.2095 });

    cementId = (await request(http()).get('/api/v1/catalog/materials')).body.find(
      (m: { code: string }) => m.code === 'cement',
    ).id;
  });

  afterAll(async () => {
    await app?.close();
  });

  async function bookAndAssign(): Promise<string> {
    const quote = await request(http())
      .post('/api/v1/bookings/quote')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        categoryCode: 'construction_material',
        materialId: cementId,
        vehicleTypeCode: 'truck_14ft',
        pickup: loc(),
        drop: loc({ state: 'Haryana', lat: 28.45, lng: 77.02 }),
        distanceKm: 12,
        declaredWeightKg: 3000,
        declaredGoodsValue: 50000,
      });
    const booking = await request(http())
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ quoteId: quote.body.quoteId });
    const bookingId = booking.body.id;
    let offerId: string | undefined;
    for (let i = 0; i < 20; i++) {
      const offers = await request(http())
        .get('/api/v1/drivers/me/offers')
        .set('Authorization', `Bearer ${driverToken}`);
      const m = offers.body.find((o: { bookingId: string }) => o.bookingId === bookingId);
      if (m) {
        offerId = m.id;
        break;
      }
      await new Promise((r) => setTimeout(r, 250));
    }
    await request(http())
      .post(`/api/v1/drivers/offers/${offerId}/accept`)
      .set('Authorization', `Bearer ${driverToken}`);
    return bookingId;
  }

  it('blocks delivery without the correct drop OTP, then succeeds with it', async () => {
    const bookingId = await bookAndAssign();
    await request(http())
      .post(`/api/v1/drivers/me/bookings/${bookingId}/dispatch`)
      .set('Authorization', `Bearer ${driverToken}`);
    await request(http())
      .post(`/api/v1/drivers/me/bookings/${bookingId}/pickup`)
      .set('Authorization', `Bearer ${driverToken}`);

    // Wrong OTP is rejected.
    const wrong = await request(http())
      .post(`/api/v1/drivers/me/bookings/${bookingId}/deliver`)
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ otp: '0000' });
    expect(wrong.status).toBe(422);
    expect(wrong.body.error.code).toBe('DROP_OTP_INVALID');

    // The customer can see the real code; using it completes delivery.
    const codes = await request(http())
      .get(`/api/v1/bookings/${bookingId}/otp`)
      .set('Authorization', `Bearer ${customerToken}`);
    const drop = codes.body.find((c: { purpose: string }) => c.purpose === 'drop').code;
    const ok = await request(http())
      .post(`/api/v1/drivers/me/bookings/${bookingId}/deliver`)
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ otp: drop });
    expect(ok.status).toBe(201);
    expect(ok.body.status).toBe('delivered');
  });

  it('applies a configured cancellation fee to the driver ledger', async () => {
    // Configure a flat assigned-stage fee.
    await request(http())
      .put('/api/v1/admin/company-settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ cancelAssignedFee: 40 });

    const bookingId = await bookAndAssign();

    // Preview shows the fee.
    const quote = await request(http())
      .get(`/api/v1/bookings/${bookingId}/cancellation-quote`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(quote.body.free).toBe(false);
    expect(quote.body.fee).toBe(40);

    const driverWalletBefore = (
      await request(http())
        .get('/api/v1/drivers/me/wallet')
        .set('Authorization', `Bearer ${driverToken}`)
    ).body.balance;

    const cancel = await request(http())
      .post(`/api/v1/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ reason: 'plans changed' });
    expect(cancel.body.status).toBe('cancelled');

    // The driver was compensated (fee credited via the ledger). Allow the async listener a moment.
    await new Promise((r) => setTimeout(r, 400));
    const after = (
      await request(http())
        .get('/api/v1/drivers/me/wallet')
        .set('Authorization', `Bearer ${driverToken}`)
    ).body.balance;
    expect(after - driverWalletBefore).toBeCloseTo(40, 2);

    await request(http())
      .put('/api/v1/admin/company-settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ cancelAssignedFee: 0 });
  });

  it('caps a claim at the declared goods value and runs the full lifecycle', async () => {
    const bookingId = await bookAndAssign();
    await request(http())
      .post(`/api/v1/drivers/me/bookings/${bookingId}/dispatch`)
      .set('Authorization', `Bearer ${driverToken}`);
    await request(http())
      .post(`/api/v1/drivers/me/bookings/${bookingId}/pickup`)
      .set('Authorization', `Bearer ${driverToken}`);
    const codes = await request(http())
      .get(`/api/v1/bookings/${bookingId}/otp`)
      .set('Authorization', `Bearer ${customerToken}`);
    const drop = codes.body.find((c: { purpose: string }) => c.purpose === 'drop').code;
    await request(http())
      .post(`/api/v1/drivers/me/bookings/${bookingId}/deliver`)
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ otp: drop });

    // Over the declared value (50,000) → rejected.
    const tooBig = await request(http())
      .post('/api/v1/claims')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ bookingId, claimType: 'damage', claimedAmount: 60000, description: 'cracked slabs' });
    expect(tooBig.status).toBe(422);
    expect(tooBig.body.error.code).toBe('CLAIM_EXCEEDS_GOODS_VALUE');

    // Within value → filed.
    const filed = await request(http())
      .post('/api/v1/claims')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ bookingId, claimType: 'damage', claimedAmount: 5000, description: 'cracked slabs' });
    expect(filed.status).toBe(201);
    const claimId = filed.body.id;

    // Admin review → resolve (approve, charge driver).
    await request(http())
      .post(`/api/v1/admin/claims/${claimId}/review`)
      .set('Authorization', `Bearer ${adminToken}`);
    const resolved = await request(http())
      .post(`/api/v1/admin/claims/${claimId}/resolve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ approve: true, resolvedAmount: 3000, chargeToDriver: true, notes: 'partial' });
    expect(resolved.status).toBe(201);
    expect(resolved.body.status).toBe('resolved');
    expect(Number(resolved.body.resolvedAmountPaise)).toBe(300000);
  });
});
