import { ValidationPipe, VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/errors/all-exceptions.filter';

describe('Pricing & fare engine (e2e)', () => {
  let app: NestExpressApplication;
  const http = () => app.getHttpServer();
  const email = process.env.BOOTSTRAP_ADMIN_EMAIL ?? 'admin@quickshift.local';
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD ?? 'ChangeMe!Bootstrap1';
  let superToken: string;
  let opsToken: string;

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

    const su = await request(http()).post('/api/v1/auth/admin/login').send({ email, password });
    superToken = su.body.accessToken;
    const opsEmail = `ops-pricing-${Date.now()}@quickshift.local`;
    await request(http())
      .post('/api/v1/admin/admins')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ email: opsEmail, password: 'ops-strong-pass-123', role: 'ops' });
    const ops = await request(http())
      .post('/api/v1/auth/admin/login')
      .send({ email: opsEmail, password: 'ops-strong-pass-123' });
    opsToken = ops.body.accessToken;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('seeds the spec commission percentages', async () => {
    const res = await request(http())
      .get('/api/v1/admin/commission-rules')
      .set('Authorization', `Bearer ${superToken}`);
    expect(res.status).toBe(200);
    const construction = res.body.find(
      (r: { categoryCode: string }) => r.categoryCode === 'construction_material',
    );
    expect(Number(construction.commissionPct)).toBe(8);
  });

  it('blocks ops from creating a pricing draft (§3 boundary)', async () => {
    const res = await request(http())
      .post('/api/v1/admin/pricing/versions')
      .set('Authorization', `Bearer ${opsToken}`)
      .send({ notes: 'ops attempt' });
    expect(res.status).toBe(403);
  });

  it('runs publish -> quote lifecycle and enforces immutability', async () => {
    const draft = await request(http())
      .post('/api/v1/admin/pricing/versions')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ notes: 'e2e' });
    expect(draft.status).toBe(201);
    const versionId = draft.body.id;

    const setRates = await request(http())
      .put(`/api/v1/admin/pricing/versions/${versionId}/rates`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        rates: [
          {
            vehicleTypeCode: 'pickup',
            baseFare: 100,
            includedKm: 2,
            perKmSlabs: [{ uptoKm: null, perKm: 10 }],
            minimumFare: 150,
            weightSurchargePerTonne: 50,
            freeWeightBaselineKg: 1000,
            gstPct: 18,
          },
        ],
      });
    expect(setRates.status).toBe(200);

    const publish = await request(http())
      .post(`/api/v1/admin/pricing/versions/${versionId}/publish`)
      .set('Authorization', `Bearer ${superToken}`);
    expect(publish.status).toBe(201);
    expect(publish.body.status).toBe('published');

    const editPublished = await request(http())
      .put(`/api/v1/admin/pricing/versions/${versionId}/rates`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ rates: [{ vehicleTypeCode: 'pickup', baseFare: 999 }] });
    expect(editPublished.status).toBe(409);
    expect(editPublished.body.error.code).toBe('PRICING_VERSION_IMMUTABLE');

    const preview = await request(http()).post('/api/v1/quotes/preview').send({
      vehicleTypeCode: 'pickup',
      categoryCode: 'construction_material',
      distanceKm: 12,
      declaredWeightKg: 3000,
    });
    expect(preview.status).toBe(200);
    expect(preview.body.breakdown.distanceFare).toBe(100);
    expect(preview.body.breakdown.weightSurcharge).toBe(100);
    expect(preview.body.breakdown.serviceSubtotal).toBe(300);
    expect(preview.body.breakdown.gst).toBe(54);
    expect(preview.body.breakdown.customerPayable).toBe(354);
    expect(preview.body.breakdown.commission).toBeUndefined();

    const sim = await request(http())
      .post('/api/v1/admin/pricing/simulate')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        vehicleTypeCode: 'pickup',
        categoryCode: 'construction_material',
        distanceKm: 12,
        declaredWeightKg: 3000,
      });
    expect(sim.body.breakdown.commission).toBe(24);
  });

  it('fails closed for a vehicle with no rate in the active version', async () => {
    const res = await request(http())
      .post('/api/v1/quotes/preview')
      .send({ vehicleTypeCode: 'crane', categoryCode: 'machine_shifting', distanceKm: 20 });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('RATES_NOT_CONFIGURED');
  });
});
