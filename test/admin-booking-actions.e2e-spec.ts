import { ValidationPipe, VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/errors/all-exceptions.filter';

/**
 * Admin booking write actions (Increment A): assign, cancel, refund. Requires Postgres + Redis +
 * migrations. Focuses on guard behaviour and RBAC — the shapes the web depends on — rather than a
 * full happy-path booking (which needs published pricing + a verified driver).
 */
describe('Admin booking write actions (e2e)', () => {
  let app: NestExpressApplication;
  const http = () => app.getHttpServer();
  const adminEmail = process.env.BOOTSTRAP_ADMIN_EMAIL ?? 'admin@quickshift.local';
  const adminPass = process.env.BOOTSTRAP_ADMIN_PASSWORD ?? 'ChangeMe!Bootstrap1';
  let adminToken: string;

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
  });

  afterAll(async () => {
    await app?.close();
  });

  const missing = '00000000-0000-0000-0000-000000000000';

  it('assign 404s a non-existent booking', async () => {
    const res = await request(http())
      .post(`/api/v1/admin/bookings/${missing}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ driverId: missing });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('BOOKING_NOT_FOUND');
  });

  it('cancel 404s a non-existent booking', async () => {
    const res = await request(http())
      .post(`/api/v1/admin/bookings/${missing}/cancel`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'test' });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('BOOKING_NOT_FOUND');
  });

  it('refund 404s a non-existent booking', async () => {
    const res = await request(http())
      .post(`/api/v1/admin/bookings/${missing}/refund`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ amount: 100, reason: 'goodwill' });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('BOOKING_NOT_FOUND');
  });

  it('validates the assign body (missing driverId)', async () => {
    const res = await request(http())
      .post(`/api/v1/admin/bookings/${missing}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});
    expect(res.status).toBe(400);
  });

  it('rejects an app (non-admin) token on a write action', async () => {
    const appTok = (
      await request(http())
        .post('/api/v1/auth/app/login')
        .send({ identityToken: `dev:+9196${Date.now().toString().slice(-8)}`, role: 'customer' })
    ).body.accessToken;
    const res = await request(http())
      .post(`/api/v1/admin/bookings/${missing}/cancel`)
      .set('Authorization', `Bearer ${appTok}`)
      .send({ reason: 'x' });
    expect([401, 403]).toContain(res.status);
  });
});
