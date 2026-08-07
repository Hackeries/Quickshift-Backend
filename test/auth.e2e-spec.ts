import { ValidationPipe, VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/errors/all-exceptions.filter';

/**
 * End-to-end auth & RBAC lifecycle. Requires Postgres(+PostGIS) + Redis and applied
 * migrations (including the seeded bootstrap super admin). Provided by CI service
 * containers and by docker-compose locally.
 */
describe('Auth & RBAC (e2e)', () => {
  let app: NestExpressApplication;
  const http = () => app.getHttpServer();

  const phone = `+9198${Date.now().toString().slice(-8)}`;
  const bootstrapEmail = process.env.BOOTSTRAP_ADMIN_EMAIL ?? 'admin@quickshift.local';
  const bootstrapPassword = process.env.BOOTSTRAP_ADMIN_PASSWORD ?? 'ChangeMe!Bootstrap1';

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
  });

  afterAll(async () => {
    await app?.close();
  });

  // --- App-user login via the local identity provider ---

  it('logs in a new driver, requires a role on first login', async () => {
    const noRole = await request(http())
      .post('/api/v1/auth/app/login')
      .send({ identityToken: `dev:${phone}` });
    expect(noRole.status).toBe(400);
    expect(noRole.body.error.code).toBe('VALIDATION_FAILED');

    const ok = await request(http())
      .post('/api/v1/auth/app/login')
      .send({ identityToken: `dev:${phone}`, role: 'driver' });
    expect(ok.status).toBe(201);
    expect(ok.body.accessToken).toBeTruthy();
    expect(ok.body.refreshToken).toBeTruthy();
    expect(ok.body.user.role).toBe('driver');
  });

  it('rejects the same phone logging in under a conflicting role', async () => {
    const res = await request(http())
      .post('/api/v1/auth/app/login')
      .send({ identityToken: `dev:${phone}`, role: 'customer' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('ROLE_CONFLICT');
  });

  it('rejects the app token on an admin-only route (audience isolation)', async () => {
    const login = await request(http())
      .post('/api/v1/auth/app/login')
      .send({ identityToken: `dev:${phone}`, role: 'driver' });
    const appToken = login.body.accessToken;

    const res = await request(http())
      .get('/api/v1/admin/admins')
      .set('Authorization', `Bearer ${appToken}`);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('TOKEN_AUDIENCE_MISMATCH');
  });

  it('/auth/me returns the app principal', async () => {
    const login = await request(http())
      .post('/api/v1/auth/app/login')
      .send({ identityToken: `dev:${phone}`, role: 'driver' });
    const res = await request(http())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${login.body.accessToken}`);
    expect(res.status).toBe(200);
    expect(res.body.audience).toBe('app');
    expect(res.body.role).toBe('driver');
  });

  // --- Refresh rotation + reuse detection ---

  it('rotates refresh tokens and revokes the family on reuse', async () => {
    const login = await request(http())
      .post('/api/v1/auth/app/login')
      .send({ identityToken: `dev:${phone}`, role: 'driver' });
    const original = login.body.refreshToken;

    const rotated = await request(http())
      .post('/api/v1/auth/app/refresh')
      .send({ refreshToken: original });
    expect(rotated.status).toBe(201);
    expect(rotated.body.refreshToken).not.toBe(original);

    // Replaying the original (now-rotated) token trips reuse detection.
    const reuse = await request(http())
      .post('/api/v1/auth/app/refresh')
      .send({ refreshToken: original });
    expect(reuse.status).toBe(401);
    expect(reuse.body.error.code).toBe('REFRESH_REUSED');

    // The rotated token is now revoked too (family revocation).
    const afterRevoke = await request(http())
      .post('/api/v1/auth/app/refresh')
      .send({ refreshToken: rotated.body.refreshToken });
    expect(afterRevoke.status).toBe(401);
  });

  // --- Admin login + RBAC ---

  it('logs in the bootstrap super admin and lists admins', async () => {
    const login = await request(http())
      .post('/api/v1/auth/admin/login')
      .send({ email: bootstrapEmail, password: bootstrapPassword });
    expect(login.status).toBe(201);
    expect(login.body.admin.role).toBe('super_admin');

    const list = await request(http())
      .get('/api/v1/admin/admins')
      .set('Authorization', `Bearer ${login.body.accessToken}`);
    expect(list.status).toBe(200);
    expect(Array.isArray(list.body)).toBe(true);
  });

  it('rejects admin login with a wrong password', async () => {
    const res = await request(http())
      .post('/api/v1/auth/admin/login')
      .send({ email: bootstrapEmail, password: 'definitely-wrong' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('enforces the ops-cannot-reach-super-admin boundary at the API', async () => {
    // Super admin creates an ops admin.
    const su = await request(http())
      .post('/api/v1/auth/admin/login')
      .send({ email: bootstrapEmail, password: bootstrapPassword });
    const opsEmail = `ops-${Date.now()}@quickshift.local`;
    const created = await request(http())
      .post('/api/v1/admin/admins')
      .set('Authorization', `Bearer ${su.body.accessToken}`)
      .send({ email: opsEmail, password: 'ops-strong-pass-123', role: 'ops' });
    expect(created.status).toBe(201);

    // Ops logs in, then is blocked from the super-admin-only route.
    const opsLogin = await request(http())
      .post('/api/v1/auth/admin/login')
      .send({ email: opsEmail, password: 'ops-strong-pass-123' });
    expect(opsLogin.status).toBe(201);

    const blocked = await request(http())
      .get('/api/v1/admin/admins')
      .set('Authorization', `Bearer ${opsLogin.body.accessToken}`);
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe('FORBIDDEN');
  });

  it('writes audit rows the super admin can read', async () => {
    const su = await request(http())
      .post('/api/v1/auth/admin/login')
      .send({ email: bootstrapEmail, password: bootstrapPassword });
    const res = await request(http())
      .get('/api/v1/admin/audit-logs?action=admin.login')
      .set('Authorization', `Bearer ${su.body.accessToken}`);
    expect(res.status).toBe(200);
    expect(res.body.total).toBeGreaterThan(0);
  });
});
