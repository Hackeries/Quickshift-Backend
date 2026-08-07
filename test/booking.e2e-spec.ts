import { ValidationPipe, VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/errors/all-exceptions.filter';

/**
 * Booking creation e2e. Requires Postgres + Redis + migrations (seeded catalog + commission
 * + bootstrap admin). Publishes pricing, then exercises quote → confirm, the compatibility/
 * weight hard blocks with suggestions, idempotent double-confirm, and cross-customer
 * isolation.
 */
describe('Compatibility & booking creation (e2e)', () => {
  let app: NestExpressApplication;
  const http = () => app.getHttpServer();
  const adminEmail = process.env.BOOTSTRAP_ADMIN_EMAIL ?? 'admin@quickshift.local';
  const adminPass = process.env.BOOTSTRAP_ADMIN_PASSWORD ?? 'ChangeMe!Bootstrap1';

  let customerToken: string;
  let otherCustomerToken: string;
  let cementId: string;

  const loc = (over: Record<string, unknown> = {}) => ({
    lat: 28.6,
    lng: 77.2,
    address: 'Test address',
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

    // Publish a pickup rate so quoting works.
    const admin = await request(http())
      .post('/api/v1/auth/admin/login')
      .send({ email: adminEmail, password: adminPass });
    const adminToken = admin.body.accessToken;
    const draft = await request(http())
      .post('/api/v1/admin/pricing/versions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ notes: 'booking-e2e' });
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
          {
            vehicleTypeCode: 'truck_17ft',
            baseFare: 120,
            includedKm: 2,
            perKmSlabs: [{ uptoKm: null, perKm: 12 }],
            gstPct: 18,
          },
        ],
      });
    await request(http())
      .post(`/api/v1/admin/pricing/versions/${draft.body.id}/publish`)
      .set('Authorization', `Bearer ${adminToken}`);

    // Two customers via the dev identity provider.
    const c1 = await request(http())
      .post('/api/v1/auth/app/login')
      .send({ identityToken: `dev:+9198${Date.now().toString().slice(-8)}`, role: 'customer' });
    customerToken = c1.body.accessToken;
    const c2 = await request(http())
      .post('/api/v1/auth/app/login')
      .send({ identityToken: `dev:+9199${Date.now().toString().slice(-8)}`, role: 'customer' });
    otherCustomerToken = c2.body.accessToken;

    const materials = await request(http()).get('/api/v1/catalog/materials');
    cementId = materials.body.find((m: { code: string }) => m.code === 'cement').id;
  });

  afterAll(async () => {
    await app?.close();
  });

  const quoteBody = (over: Record<string, unknown> = {}) => ({
    categoryCode: 'construction_material',
    materialId: cementId,
    vehicleTypeCode: 'truck_14ft',
    pickup: loc(),
    drop: loc({ state: 'Haryana', city: 'Gurugram', pincode: '122001' }),
    distanceKm: 12,
    declaredWeightKg: 3000,
    declaredGoodsValue: 80000,
    ...over,
  });

  it('quotes then confirms a valid booking, freezing the fare', async () => {
    const quote = await request(http())
      .post('/api/v1/bookings/quote')
      .set('Authorization', `Bearer ${customerToken}`)
      .send(quoteBody());
    expect(quote.status).toBe(201);
    expect(quote.body.quoteId).toBeDefined();
    // base 100 + 10km×10 = 200; GST 18% = 36 → 236. cement fits enclosed 14ft, 3000<5000.
    expect(quote.body.customerPayable).toBe(236);
    expect(quote.body.fare.commission).toBeUndefined(); // stripped for customer

    const confirm = await request(http())
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ quoteId: quote.body.quoteId });
    expect(confirm.status).toBe(201);
    expect(confirm.body.bookingCode).toMatch(/^QS-/);
    expect(confirm.body.customerPayable).toBe(236);
    expect(confirm.body.status).toBe('created');
  });

  it('HARD-BLOCKS an overweight booking and suggests a bigger vehicle', async () => {
    const res = await request(http())
      .post('/api/v1/bookings/quote')
      .set('Authorization', `Bearer ${customerToken}`)
      .send(quoteBody({ declaredWeightKg: 6000 })); // > 14ft 5000kg cap
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VEHICLE_OVERWEIGHT');
    expect(res.body.error.details.suggestedVehicleTypeCode).toBe('truck_17ft');
  });

  it('HARD-BLOCKS an incompatible booking (cement in an open vehicle) with a suggestion', async () => {
    const res = await request(http())
      .post('/api/v1/bookings/quote')
      .set('Authorization', `Bearer ${customerToken}`)
      .send(quoteBody({ vehicleTypeCode: 'pickup', declaredWeightKg: 500 }));
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VEHICLE_INCOMPATIBLE');
    expect(res.body.error.details.reason).toBe('REQUIRES_ENCLOSED');
    expect(res.body.error.details.suggestedVehicleTypeCode).toBeDefined();
  });

  it('is idempotent: double-confirm with the same key creates one booking', async () => {
    const quote = await request(http())
      .post('/api/v1/bookings/quote')
      .set('Authorization', `Bearer ${customerToken}`)
      .send(quoteBody());
    const key = randomUUID();
    const first = await request(http())
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Idempotency-Key', key)
      .send({ quoteId: quote.body.quoteId });
    const second = await request(http())
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Idempotency-Key', key)
      .send({ quoteId: quote.body.quoteId });
    expect(first.body.bookingCode).toBe(second.body.bookingCode);
  });

  it('rejects reusing a consumed quote (different idempotency key)', async () => {
    const quote = await request(http())
      .post('/api/v1/bookings/quote')
      .set('Authorization', `Bearer ${customerToken}`)
      .send(quoteBody());
    await request(http())
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ quoteId: quote.body.quoteId });
    const reuse = await request(http())
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ quoteId: quote.body.quoteId });
    expect(reuse.status).toBe(409);
    expect(reuse.body.error.code).toBe('QUOTE_ALREADY_CONSUMED');
  });

  it("does not let a customer read another customer's booking", async () => {
    const quote = await request(http())
      .post('/api/v1/bookings/quote')
      .set('Authorization', `Bearer ${customerToken}`)
      .send(quoteBody());
    const booking = await request(http())
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ quoteId: quote.body.quoteId });

    const asOther = await request(http())
      .get(`/api/v1/bookings/${booking.body.id}`)
      .set('Authorization', `Bearer ${otherCustomerToken}`);
    expect(asOther.status).toBe(404);
    expect(asOther.body.error.code).toBe('BOOKING_NOT_FOUND');
  });
});
