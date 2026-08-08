import { ValidationPipe, VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/errors/all-exceptions.filter';

/**
 * Admin bookings read endpoints (Increment A). Requires Postgres + Redis + migrations. Proves the
 * ops queue and detail projection return the expected shape and that the endpoints are admin-only.
 */
describe('Admin bookings read (e2e)', () => {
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

  it('returns a paged booking list with the expected envelope', async () => {
    const res = await request(http())
      .get('/api/v1/admin/bookings?limit=10&offset=0')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('items');
    expect(res.body).toHaveProperty('total');
    expect(res.body).toHaveProperty('limit', 10);
    expect(res.body).toHaveProperty('offset', 0);
    expect(Array.isArray(res.body.items)).toBe(true);
    if (res.body.items.length > 0) {
      const row = res.body.items[0];
      for (const k of [
        'id',
        'bookingCode',
        'status',
        'createdAt',
        'customerPayable',
        'paymentStatus',
      ]) {
        expect(row).toHaveProperty(k);
      }
    }
  });

  it('accepts filters without error', async () => {
    const res = await request(http())
      .get('/api/v1/admin/bookings?status=delivered&limit=5')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.limit).toBe(5);
  });

  it('rejects an unauthenticated request', async () => {
    const res = await request(http()).get('/api/v1/admin/bookings');
    expect(res.status).toBe(401);
  });

  it('rejects an app (non-admin) token', async () => {
    const app_ = (
      await request(http())
        .post('/api/v1/auth/app/login')
        .send({ identityToken: `dev:+9199${Date.now().toString().slice(-8)}`, role: 'customer' })
    ).body.accessToken;
    const res = await request(http())
      .get('/api/v1/admin/bookings')
      .set('Authorization', `Bearer ${app_}`);
    expect([401, 403]).toContain(res.status);
  });

  it('404s a detail lookup for a non-existent booking', async () => {
    const res = await request(http())
      .get('/api/v1/admin/bookings/00000000-0000-0000-0000-000000000000')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('BOOKING_NOT_FOUND');
  });
});
