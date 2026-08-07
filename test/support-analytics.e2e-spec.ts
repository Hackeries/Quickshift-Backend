import { ValidationPipe, VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/errors/all-exceptions.filter';

/**
 * Support + analytics e2e. Requires Postgres + Redis + migrations. Proves a customer can open a
 * ticket and thread messages, an admin can reply and resolve it, and the analytics overview
 * returns the expected shape.
 */
describe('Support & analytics (e2e)', () => {
  let app: NestExpressApplication;
  const http = () => app.getHttpServer();
  const adminEmail = process.env.BOOTSTRAP_ADMIN_EMAIL ?? 'admin@quickshift.local';
  const adminPass = process.env.BOOTSTRAP_ADMIN_PASSWORD ?? 'ChangeMe!Bootstrap1';

  let adminToken: string;
  let customerToken: string;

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
    customerToken = (
      await request(http())
        .post('/api/v1/auth/app/login')
        .send({ identityToken: `dev:+9198${Date.now().toString().slice(-8)}`, role: 'customer' })
    ).body.accessToken;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('runs a support ticket lifecycle: open → admin reply → resolve → requester reply reopens', async () => {
    const open = await request(http())
      .post('/api/v1/support/tickets')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        subject: 'Where is my delivery?',
        description: 'Driver has not arrived.',
        priority: 'high',
      });
    expect(open.status).toBe(201);
    const ticketId = open.body.id;
    expect(open.body.status).toBe('open');

    // Admin sees it, replies, and moves it to resolved.
    const adminView = await request(http())
      .get(`/api/v1/admin/support/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminView.body.thread.length).toBe(1); // opening description

    await request(http())
      .post(`/api/v1/admin/support/tickets/${ticketId}/messages`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ body: 'Your driver is 5 minutes away.' });
    const resolved = await request(http())
      .patch(`/api/v1/admin/support/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'resolved' });
    expect(resolved.body.status).toBe('resolved');

    // Customer replies → ticket reopens to in_progress.
    await request(http())
      .post(`/api/v1/support/tickets/${ticketId}/messages`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ body: 'Still not here.' });
    const reView = await request(http())
      .get(`/api/v1/support/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(reView.body.ticket.status).toBe('in_progress');
    expect(reView.body.thread.length).toBe(3);
  });

  it("does not let a customer read someone else's ticket", async () => {
    const other = (
      await request(http())
        .post('/api/v1/auth/app/login')
        .send({ identityToken: `dev:+9197${Date.now().toString().slice(-8)}`, role: 'customer' })
    ).body.accessToken;
    const open = await request(http())
      .post('/api/v1/support/tickets')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ subject: 'Private', description: 'Sensitive.' });
    const peek = await request(http())
      .get(`/api/v1/support/tickets/${open.body.id}`)
      .set('Authorization', `Bearer ${other}`);
    expect(peek.status).toBe(404);
  });

  it('returns an analytics overview with the expected shape', async () => {
    const res = await request(http())
      .get('/api/v1/admin/analytics/overview')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('bookings.total');
    expect(res.body).toHaveProperty('bookings.cancellationRate');
    expect(res.body).toHaveProperty('revenue.gmv');
    expect(res.body).toHaveProperty('revenue.commission');
    expect(res.body).toHaveProperty('drivers.total');
    expect(res.body).toHaveProperty('claims.byStatus');
  });

  it('serves booking trend and top-driver leaderboards', async () => {
    const trend = await request(http())
      .get('/api/v1/admin/analytics/bookings-trend?days=7')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(trend.status).toBe(200);
    expect(Array.isArray(trend.body)).toBe(true);

    const top = await request(http())
      .get('/api/v1/admin/analytics/top-drivers?limit=5')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(top.status).toBe(200);
    expect(Array.isArray(top.body)).toBe(true);
  });
});
