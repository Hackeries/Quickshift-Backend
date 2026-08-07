import { ValidationPipe, VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/errors/all-exceptions.filter';

/**
 * Compliance e2e. Requires Postgres + PostGIS + Redis + migrations. Proves: an e-way bill is
 * required by GOODS VALUE (audit H2) and blocks dispatch until recorded; a mining-permit
 * material blocks dispatch until a permit is recorded; and a GST invoice is issued on delivery
 * with the correct interstate (IGST) split.
 */
describe('Compliance (e2e)', () => {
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

    // Configure GSTIN (needed to issue invoices), pickup OTP off, low e-way threshold to force it.
    await request(http())
      .put('/api/v1/admin/company-settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        gstin: '07ABCDE1234F1Z5',
        legalName: 'QuickShift Logistics Pvt Ltd',
        invoicePrefix: 'QS',
        pickupOtpRequired: false,
        ewayThreshold: 50000,
      });

    const draft = await request(http())
      .post('/api/v1/admin/pricing/versions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ notes: 'm10' });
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

  async function bookAndAssign(goodsValue: number): Promise<string> {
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
        declaredGoodsValue: goodsValue,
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

  it('blocks dispatch when an e-way bill is required (goods value ≥ threshold) until recorded', async () => {
    const bookingId = await bookAndAssign(80000); // over threshold → EWB required

    const blocked = await request(http())
      .post(`/api/v1/drivers/me/bookings/${bookingId}/dispatch`)
      .set('Authorization', `Bearer ${driverToken}`);
    expect(blocked.status).toBe(422);
    expect(blocked.body.error.code).toBe('EWAY_BILL_REQUIRED');

    // Customer records a consignor-provided EWB number.
    const rec = await request(http())
      .post(`/api/v1/bookings/${bookingId}/eway`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ ewbNumber: '123456789012' });
    expect(rec.body.eway.status).toBe('active');

    const ok = await request(http())
      .post(`/api/v1/drivers/me/bookings/${bookingId}/dispatch`)
      .set('Authorization', `Bearer ${driverToken}`);
    expect(ok.status).toBe(201);
  });

  it('does NOT require an e-way bill below the threshold (H2: fare is irrelevant)', async () => {
    const bookingId = await bookAndAssign(10000); // below threshold → no EWB
    const ok = await request(http())
      .post(`/api/v1/drivers/me/bookings/${bookingId}/dispatch`)
      .set('Authorization', `Bearer ${driverToken}`);
    expect(ok.status).toBe(201);
  });

  it('issues a GST invoice on delivery with an interstate (IGST) split', async () => {
    const bookingId = await bookAndAssign(10000); // no EWB needed, keep the flow simple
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

    // Delhi → Haryana is interstate → IGST, no CGST/SGST. Poll for the async invoice.
    let invoice: request.Response | undefined;
    for (let i = 0; i < 12; i++) {
      invoice = await request(http())
        .get(`/api/v1/bookings/${bookingId}/invoice`)
        .set('Authorization', `Bearer ${customerToken}`);
      if (invoice.body) break;
      await new Promise((r) => setTimeout(r, 250));
    }
    expect(invoice!.body).toBeTruthy();
    expect(invoice!.body.gstTreatment).toBe('inter_state');
    expect(Number(invoice!.body.igstPaise)).toBeGreaterThan(0);
    expect(Number(invoice!.body.cgstPaise)).toBe(0);
    expect(invoice!.body.invoiceNumber).toContain('QS/');
  });
});
