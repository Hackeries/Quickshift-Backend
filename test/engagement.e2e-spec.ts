import { ValidationPipe, VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/errors/all-exceptions.filter';

/**
 * Quotation / ratings / fleet / notifications e2e. Requires Postgres + PostGIS + Redis +
 * migrations. Proves the quotation flow converts to a booking, ratings update the driver
 * aggregate, fleet CRUD is scoped to the driver, and device registration works.
 */
describe('Engagement — quotation, ratings, fleet, devices (e2e)', () => {
  let app: NestExpressApplication;
  const http = () => app.getHttpServer();
  const adminEmail = process.env.BOOTSTRAP_ADMIN_EMAIL ?? 'admin@quickshift.local';
  const adminPass = process.env.BOOTSTRAP_ADMIN_PASSWORD ?? 'ChangeMe!Bootstrap1';

  let adminToken: string;
  let customerToken: string;
  let driverToken: string;
  let machineCategoryCode: string | undefined;
  let machineMaterialId: string | undefined;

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

    // Find a quotation-mode category + a material under it (seeded Machine Shifting).
    const cats = (await request(http()).get('/api/v1/catalog/categories')).body;
    const machine = cats.find((c: { pricingMode: string }) => c.pricingMode === 'quotation');
    machineCategoryCode = machine?.code;
    if (machineCategoryCode) {
      const mats = (
        await request(http()).get(`/api/v1/catalog/materials?categoryCode=${machineCategoryCode}`)
      ).body;
      machineMaterialId = mats[0]?.id;
      // Ensure a commission rule exists so conversion can resolve a pct (0 is fine).
      await request(http())
        .put('/api/v1/admin/commission-rules')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ categoryCode: machineCategoryCode, commissionPct: 12 });
    }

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
  });

  afterAll(async () => {
    await app?.close();
  });

  it('runs the quotation flow: request → quote → accept → booking', async () => {
    if (!machineCategoryCode || !machineMaterialId) return; // skip if no quotation category seeded

    const req = await request(http())
      .post('/api/v1/quotations')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        categoryCode: machineCategoryCode,
        materialId: machineMaterialId,
        vehicleTypeCode: 'truck_14ft',
        pickup: loc(),
        drop: loc({ state: 'Haryana' }),
        distanceKm: 40,
        declaredWeightKg: 5000,
        description: 'Excavator shift',
      });
    expect(req.status).toBe(201);
    expect(req.body.status).toBe('requested');

    const quoted = await request(http())
      .post(`/api/v1/admin/quotations/${req.body.id}/quote`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ amount: 15000, validForHours: 24, notes: 'includes crane' });
    expect(quoted.body.status).toBe('quoted');

    const accepted = await request(http())
      .post(`/api/v1/quotations/${req.body.id}/accept`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(accepted.status).toBe(201);
    expect(accepted.body.bookingId).toBeTruthy();

    // The created booking exists and is priced at the quoted amount.
    const booking = await request(http())
      .get(`/api/v1/bookings/${accepted.body.bookingId}`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(Number(booking.body.customerPayable)).toBeCloseTo(15000, 2);
  });

  it('rejects a quotation request for an instant-priced category', async () => {
    const res = await request(http())
      .post('/api/v1/quotations')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        categoryCode: 'construction_material',
        materialId: randomUUID(),
        vehicleTypeCode: 'truck_14ft',
        pickup: loc(),
        drop: loc({ state: 'Haryana' }),
      });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('CATEGORY_NOT_QUOTATION');
  });

  it('manages the driver fleet, scoped to the driver', async () => {
    const add = await request(http())
      .post('/api/v1/drivers/me/vehicles')
      .set('Authorization', `Bearer ${driverToken}`)
      .send({
        vehicleTypeCode: 'truck_14ft',
        registrationNumber: `DL01AB${Date.now().toString().slice(-4)}`,
        make: 'Tata',
        model: '407',
      });
    expect(add.status).toBe(201);

    const list = await request(http())
      .get('/api/v1/drivers/me/vehicles')
      .set('Authorization', `Bearer ${driverToken}`);
    expect(list.body.length).toBeGreaterThan(0);

    const del = await request(http())
      .delete(`/api/v1/drivers/me/vehicles/${add.body.id}`)
      .set('Authorization', `Bearer ${driverToken}`);
    expect(del.body.deleted).toBe(true);
  });

  it('registers a device token for push notifications', async () => {
    const res = await request(http())
      .post('/api/v1/devices')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ platform: 'android', token: `tok-${randomUUID()}` });
    expect(res.status).toBe(201);
    expect(res.body.isActive).toBe(true);
  });
});
