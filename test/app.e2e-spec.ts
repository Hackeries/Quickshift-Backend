import { ValidationPipe, VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/errors/all-exceptions.filter';

/**
 * End-to-end smoke test. Requires Postgres(+PostGIS) and Redis — provided by the CI
 * service containers (and by docker-compose locally). Migrations must be applied first
 * (`npm run migration:run`) so the idempotency table exists.
 */
describe('QuickShift backend (e2e)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication<NestExpressApplication>();
    app.setGlobalPrefix('api');
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('GET /api/v1/health/live → liveness ok', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health/live');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('GET /api/v1/health → readiness ok (db + postgis + redis up)', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.info).toHaveProperty('database');
    expect(res.body.info).toHaveProperty('postgis');
    expect(res.body.info).toHaveProperty('redis');
  });

  it('echoes X-Request-Id and returns it in the body', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/system/request-id')
      .set('X-Request-Id', 'trace-abc-123');
    expect(res.headers['x-request-id']).toBe('trace-abc-123');
    expect(res.body.requestId).toBe('trace-abc-123');
  });

  it('renders the error envelope with a stable code for a domain error', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/system/boom');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
    expect(res.body.error).toHaveProperty('requestId');
    expect(res.body.error).toHaveProperty('timestamp');
    expect(res.body.error.path).toContain('/system/boom');
  });

  it('rejects a @Idempotent() call with no Idempotency-Key', async () => {
    const res = await request(app.getHttpServer()).post('/api/v1/system/echo').send({ a: 1 });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('IDEMPOTENCY_KEY_MISSING');
  });

  it('replays the original response for a repeated Idempotency-Key + identical body', async () => {
    const key = `e2e-${Date.now()}-abcdefgh`;
    const first = await request(app.getHttpServer())
      .post('/api/v1/system/echo')
      .set('Idempotency-Key', key)
      .send({ a: 1 });
    const second = await request(app.getHttpServer())
      .post('/api/v1/system/echo')
      .set('Idempotency-Key', key)
      .send({ a: 1 });

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    // Same token proves the second response was replayed, not recomputed.
    expect(second.body.token).toBe(first.body.token);
    expect(second.headers['idempotent-replayed']).toBe('true');
  });

  it('returns IDEMPOTENCY_CONFLICT when the same key is reused with a different body', async () => {
    const key = `e2e-conflict-${Date.now()}-abcdefgh`;
    await request(app.getHttpServer())
      .post('/api/v1/system/echo')
      .set('Idempotency-Key', key)
      .send({ a: 1 });
    const conflict = await request(app.getHttpServer())
      .post('/api/v1/system/echo')
      .set('Idempotency-Key', key)
      .send({ a: 999 });

    expect(conflict.status).toBe(409);
    expect(conflict.body.error.code).toBe('IDEMPOTENCY_CONFLICT');
  });
});
