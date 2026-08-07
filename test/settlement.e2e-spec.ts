import { ValidationPipe, VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/errors/all-exceptions.filter';

/**
 * Settlement e2e. Requires Postgres + PostGIS + Redis + migrations. Drives a booking through
 * the full lifecycle to delivered, verifies auto-settlement credits the driver wallet with
 * the correct net (from the frozen snapshot), that the ledger reconciles to the balance, and
 * that a payout debits the wallet. TDS defaults to 0; the test also flips it on to prove the
 * deduction path.
 */
describe('Wallet & settlement (e2e)', () => {
  let app: NestExpressApplication;
  const http = () => app.getHttpServer();
  const adminEmail = process.env.BOOTSTRAP_ADMIN_EMAIL ?? 'admin@quickshift.local';
  const adminPass = process.env.BOOTSTRAP_ADMIN_PASSWORD ?? 'ChangeMe!Bootstrap1';

  let adminToken: string;
  let customerToken: string;
  let driverToken: string;
  let cementId: string;
  let driverId: string;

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

    // Ensure TDS is 0 for the main path.
    await request(http())
      .put('/api/v1/admin/company-settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ tdsRatePct: 0 });

    // Publish a rate.
    const draft = await request(http())
      .post('/api/v1/admin/pricing/versions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ notes: 'settle-e2e' });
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
            gstPct: 18,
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

    const profile = await request(http())
      .post('/api/v1/drivers/me')
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ displayName: 'Ravi', vehicleTypeCode: 'truck_14ft' });
    driverId = profile.body.id;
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

  async function bookThroughDelivery(): Promise<string> {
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
      });
    const booking = await request(http())
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ quoteId: quote.body.quoteId });
    const bookingId = booking.body.id;

    // Poll for the offer, accept it.
    let offerId: string | undefined;
    for (let i = 0; i < 20; i++) {
      const offers = await request(http())
        .get('/api/v1/drivers/me/offers')
        .set('Authorization', `Bearer ${driverToken}`);
      const match = offers.body.find((o: { bookingId: string }) => o.bookingId === bookingId);
      if (match) {
        offerId = match.id;
        break;
      }
      await new Promise((r) => setTimeout(r, 250));
    }
    await request(http())
      .post(`/api/v1/drivers/offers/${offerId}/accept`)
      .set('Authorization', `Bearer ${driverToken}`);

    // Drive the trip to delivered.
    await request(http())
      .post(`/api/v1/drivers/me/bookings/${bookingId}/dispatch`)
      .set('Authorization', `Bearer ${driverToken}`);
    await request(http())
      .post(`/api/v1/drivers/me/bookings/${bookingId}/pickup`)
      .set('Authorization', `Bearer ${driverToken}`);
    await request(http())
      .post(`/api/v1/drivers/me/bookings/${bookingId}/deliver`)
      .set('Authorization', `Bearer ${driverToken}`);
    return bookingId;
  }

  it('auto-settles on delivery: wallet credited with net, ledger reconciles', async () => {
    await bookThroughDelivery();

    // Fare: base100 + 10km×10=100 + weight (3000-0)/1000×0=0 → service 300; commission 8% = 24.
    // TDS 0 → net = 276.
    const wallet = await request(http())
      .get('/api/v1/drivers/me/wallet')
      .set('Authorization', `Bearer ${driverToken}`);
    expect(wallet.body.balance).toBeCloseTo(276, 2);

    const ledger = await request(http())
      .get('/api/v1/drivers/me/wallet/ledger')
      .set('Authorization', `Bearer ${driverToken}`);
    const sum = ledger.body.reduce((acc: number, e: { amount: number }) => acc + e.amount, 0);
    expect(sum).toBeCloseTo(wallet.body.balance, 2);
    // Entries present: trip_earning + commission_deduction (no reimbursement/tds this trip).
    const types = ledger.body.map((e: { entryType: string }) => e.entryType);
    expect(types).toEqual(expect.arrayContaining(['trip_earning', 'commission_deduction']));
  });

  it('is idempotent: re-settling the same booking does not double-credit', async () => {
    const bookingId = await bookThroughDelivery();
    const before = (
      await request(http())
        .get('/api/v1/drivers/me/wallet')
        .set('Authorization', `Bearer ${driverToken}`)
    ).body.balance;
    // Manual admin settle on an already-settled booking → same settlement, no extra credit.
    await request(http())
      .post(`/api/v1/admin/bookings/${bookingId}/settle`)
      .set('Authorization', `Bearer ${adminToken}`);
    const after = (
      await request(http())
        .get('/api/v1/drivers/me/wallet')
        .set('Authorization', `Bearer ${driverToken}`)
    ).body.balance;
    expect(after).toBeCloseTo(before, 2);
  });

  it('applies a configured TDS rate on a fresh settlement', async () => {
    await request(http())
      .put('/api/v1/admin/company-settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ tdsRatePct: 2 });

    const before = (
      await request(http())
        .get('/api/v1/drivers/me/wallet')
        .set('Authorization', `Bearer ${driverToken}`)
    ).body.balance;
    await bookThroughDelivery();
    const after = (
      await request(http())
        .get('/api/v1/drivers/me/wallet')
        .set('Authorization', `Bearer ${driverToken}`)
    ).body.balance;

    // netBeforeTds = 276; TDS 2% = 5.52; net = 270.48 added.
    expect(after - before).toBeCloseTo(270.48, 2);

    await request(http())
      .put('/api/v1/admin/company-settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ tdsRatePct: 0 });
  });

  it('processes a payout: debits the wallet and records the intent', async () => {
    const wallet = await request(http())
      .get('/api/v1/drivers/me/wallet')
      .set('Authorization', `Bearer ${driverToken}`);
    const balance = wallet.body.balance;

    const payout = await request(http())
      .post(`/api/v1/admin/drivers/${driverId}/payout`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ amount: 100 });
    expect(payout.status).toBe(201);
    expect(payout.body.status).toBe('pending');

    const after = await request(http())
      .get('/api/v1/drivers/me/wallet')
      .set('Authorization', `Bearer ${driverToken}`);
    expect(after.body.balance).toBeCloseTo(balance - 100, 2);
  });

  it('rejects a payout that exceeds the wallet balance', async () => {
    const res = await request(http())
      .post(`/api/v1/admin/drivers/${driverId}/payout`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ amount: 999999 });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('INSUFFICIENT_WALLET_BALANCE');
  });
});
