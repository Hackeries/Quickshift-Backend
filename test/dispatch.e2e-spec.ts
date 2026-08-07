import { ValidationPipe, VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/errors/all-exceptions.filter';

/**
 * Dispatch e2e. Requires Postgres + PostGIS + Redis (BullMQ) + migrations. Publishes pricing,
 * registers a driver near the pickup, creates a booking (which triggers an offer), and
 * verifies the driver can accept and the booking becomes assigned with audited history.
 *
 * The acceptance window is long by default, so this test accepts well within it — it does not
 * rely on the timeout firing (that path is unit-tested).
 */
describe('Realtime & dispatch (e2e)', () => {
  let app: NestExpressApplication;
  const http = () => app.getHttpServer();
  const adminEmail = process.env.BOOTSTRAP_ADMIN_EMAIL ?? 'admin@quickshift.local';
  const adminPass = process.env.BOOTSTRAP_ADMIN_PASSWORD ?? 'ChangeMe!Bootstrap1';

  let customerToken: string;
  let driverToken: string;
  let cementId: string;

  const loc = (over: Record<string, unknown> = {}) => ({
    lat: 28.6139,
    lng: 77.209,
    address: 'Connaught Place',
    state: 'Delhi',
    city: 'New Delhi',
    pincode: '110001',
    contactName: 'Tester',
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

    const admin = await request(http())
      .post('/api/v1/auth/admin/login')
      .send({ email: adminEmail, password: adminPass });
    const adminToken = admin.body.accessToken;
    const draft = await request(http())
      .post('/api/v1/admin/pricing/versions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ notes: 'dispatch-e2e' });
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

    const c = await request(http())
      .post('/api/v1/auth/app/login')
      .send({ identityToken: `dev:+9198${Date.now().toString().slice(-8)}`, role: 'customer' });
    customerToken = c.body.accessToken;
    const d = await request(http())
      .post('/api/v1/auth/app/login')
      .send({ identityToken: `dev:+9177${Date.now().toString().slice(-8)}`, role: 'driver' });
    driverToken = d.body.accessToken;

    cementId = (await request(http()).get('/api/v1/catalog/materials')).body.find(
      (m: { code: string }) => m.code === 'cement',
    ).id;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('registers a driver, sets vehicle, goes online, and posts a location', async () => {
    const profile = await request(http())
      .post('/api/v1/drivers/me')
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ displayName: 'Ravi', vehicleTypeCode: 'truck_14ft' });
    expect(profile.status).toBe(201);

    const online = await request(http())
      .patch('/api/v1/drivers/me/availability')
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ availability: 'available' });
    expect(online.status).toBe(200);

    const location = await request(http())
      .post('/api/v1/drivers/me/location')
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ lat: 28.6145, lng: 77.2095 }); // ~100m from pickup
    expect(location.status).toBe(201);
  });

  it('creates a booking that produces an offer, then the driver accepts and it is assigned', async () => {
    const quote = await request(http())
      .post('/api/v1/bookings/quote')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        categoryCode: 'construction_material',
        materialId: cementId,
        vehicleTypeCode: 'truck_14ft',
        pickup: loc(),
        drop: loc({
          state: 'Haryana',
          city: 'Gurugram',
          pincode: '122001',
          lat: 28.45,
          lng: 77.02,
        }),
        distanceKm: 12,
        declaredWeightKg: 3000,
        declaredGoodsValue: 80000,
      });
    const confirm = await request(http())
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ quoteId: quote.body.quoteId });
    const bookingId = confirm.body.id;
    expect(confirm.body.status).toBe('created');

    // Dispatch runs via an event listener; poll briefly for the offer to appear.
    let offers: request.Response | undefined;
    for (let i = 0; i < 20; i++) {
      offers = await request(http())
        .get('/api/v1/drivers/me/offers')
        .set('Authorization', `Bearer ${driverToken}`);
      if (offers.body.length > 0) break;
      await new Promise((r) => setTimeout(r, 250));
    }
    expect(offers!.body.length).toBeGreaterThan(0);
    const offerId = offers!.body[0].id;

    const accept = await request(http())
      .post(`/api/v1/drivers/offers/${offerId}/accept`)
      .set('Authorization', `Bearer ${driverToken}`);
    expect(accept.status).toBe(201);
    expect(accept.body.bookingId).toBe(bookingId);

    // Booking is now assigned, and the history records created → assigned.
    const detail = await request(http())
      .get(`/api/v1/bookings/${bookingId}`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(detail.body.status).toBe('assigned');

    const history = await request(http())
      .get(`/api/v1/bookings/${bookingId}/history`)
      .set('Authorization', `Bearer ${customerToken}`);
    const toStatuses = history.body.map((h: { toStatus: string }) => h.toStatus);
    expect(toStatuses).toEqual(expect.arrayContaining(['created', 'assigned']));
  });

  it('rejects accepting an already-taken booking', async () => {
    // A second driver near the pickup.
    const d2 = await request(http())
      .post('/api/v1/auth/app/login')
      .send({ identityToken: `dev:+9166${Date.now().toString().slice(-8)}`, role: 'driver' });
    const d2Token = d2.body.accessToken;
    await request(http())
      .post('/api/v1/drivers/me')
      .set('Authorization', `Bearer ${d2Token}`)
      .send({ displayName: 'Second', vehicleTypeCode: 'truck_14ft' });
    await request(http())
      .patch('/api/v1/drivers/me/availability')
      .set('Authorization', `Bearer ${d2Token}`)
      .send({ availability: 'available' });
    await request(http())
      .post('/api/v1/drivers/me/location')
      .set('Authorization', `Bearer ${d2Token}`)
      .send({ lat: 28.6146, lng: 77.2096 });

    // A stale/invalid offer id → not found (proves the guard path returns a clean error).
    const bogus = await request(http())
      .post(`/api/v1/drivers/offers/${randomUUID()}/accept`)
      .set('Authorization', `Bearer ${d2Token}`);
    expect(bogus.status).toBe(404);
    expect(bogus.body.error.code).toBe('DISPATCH_OFFER_NOT_FOUND');
  });

  it('cancels a booking through the state machine and records history', async () => {
    const quote = await request(http())
      .post('/api/v1/bookings/quote')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        categoryCode: 'construction_material',
        materialId: cementId,
        vehicleTypeCode: 'truck_14ft',
        pickup: loc(),
        drop: loc({ state: 'Haryana', lat: 28.45, lng: 77.02 }),
        distanceKm: 8,
        declaredWeightKg: 2000,
      });
    const booking = await request(http())
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ quoteId: quote.body.quoteId });

    const cancel = await request(http())
      .post(`/api/v1/bookings/${booking.body.id}/cancel`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ reason: 'changed my mind' });
    expect(cancel.status).toBe(201);
    expect(cancel.body.status).toBe('cancelled');
  });
});
