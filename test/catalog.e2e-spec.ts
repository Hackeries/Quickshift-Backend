import { ValidationPipe, VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/errors/all-exceptions.filter';

/**
 * Catalog & config e2e. Requires Postgres + Redis + applied migrations (incl. the seeded
 * catalog + bootstrap admin). Covers the audit-H1 regression (all vehicle attributes
 * settable/readable), the §3 RBAC boundary (ops read-only), and §4.2 compatibility.
 */
describe('Catalog & config (e2e)', () => {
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

    // Create + log in an ops admin for RBAC checks.
    const opsEmail = `ops-catalog-${Date.now()}@quickshift.local`;
    await request(http())
      .post('/api/v1/admin/admins')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ email: opsEmail, password: 'ops-strong-pass-123', role: 'ops' });
    const opsLogin = await request(http())
      .post('/api/v1/auth/admin/login')
      .send({ email: opsEmail, password: 'ops-strong-pass-123' });
    opsToken = opsLogin.body.accessToken;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('exposes the seeded catalog publicly (no auth needed)', async () => {
    const cats = await request(http()).get('/api/v1/catalog/categories');
    expect(cats.status).toBe(200);
    expect(cats.body.length).toBeGreaterThanOrEqual(5);

    const vts = await request(http()).get('/api/v1/catalog/vehicle-types');
    expect(vts.body.some((v: { code: string }) => v.code === 'hydra')).toBe(true);
  });

  // --- Audit H1 regression: every compatibility attribute is settable AND readable ---
  it('creates a vehicle type with crane/enclosed/flatbed/dimensions and reads them back', async () => {
    const code = `vt_${Date.now()}`;
    const created = await request(http())
      .post('/api/v1/admin/vehicle-types')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        code,
        name: 'Test Crane Flatbed',
        capacityKg: 18000,
        bodyType: 'flatbed',
        hasCrane: true,
        isEnclosed: false,
        isFlatbed: true,
        maxLengthFt: 40,
        maxWidthFt: 8,
        maxHeightFt: 10,
      });
    expect(created.status).toBe(201);
    expect(created.body.hasCrane).toBe(true);
    expect(created.body.isFlatbed).toBe(true);
    // numeric columns round-trip as strings — the value is what matters.
    expect(Number(created.body.maxLengthFt)).toBe(40);

    // Update the H1 attributes and confirm they change.
    const updated = await request(http())
      .patch(`/api/v1/admin/vehicle-types/${created.body.id}`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ hasCrane: false, maxLengthFt: 45 });
    expect(updated.body.hasCrane).toBe(false);
    expect(Number(updated.body.maxLengthFt)).toBe(45);
  });

  // --- §3 RBAC boundary: ops can read catalog, cannot write ---
  it('allows ops to read but blocks ops from writing catalog', async () => {
    const read = await request(http())
      .get('/api/v1/admin/vehicle-types')
      .set('Authorization', `Bearer ${opsToken}`);
    expect(read.status).toBe(200);

    const write = await request(http())
      .post('/api/v1/admin/vehicle-types')
      .set('Authorization', `Bearer ${opsToken}`)
      .send({ code: `ops_vt_${Date.now()}`, name: 'X', capacityKg: 1000, bodyType: 'open' });
    expect(write.status).toBe(403);
    expect(write.body.error.code).toBe('FORBIDDEN');
  });

  // --- §4.2 compatibility on seeded data ---
  it('computes only enclosed vehicles as compatible for cement (weatherproofing)', async () => {
    const materials = await request(http()).get('/api/v1/catalog/materials?categoryId=');
    const cement = (await request(http()).get('/api/v1/catalog/materials')).body.find(
      (m: { code: string }) => m.code === 'cement',
    );
    expect(cement).toBeTruthy();

    const compat = await request(http()).get(
      `/api/v1/catalog/materials/${cement.id}/compatible-vehicles`,
    );
    expect(compat.status).toBe(200);
    const codes = compat.body.map((v: { code: string; isEnclosed: boolean }) => v.code);
    // Every returned vehicle must be enclosed; open/flatbed-only ones excluded.
    expect(compat.body.every((v: { isEnclosed: boolean }) => v.isEnclosed)).toBe(true);
    expect(codes).not.toContain('pickup'); // pickup is open flatbed
    void materials;
  });

  it('computes only crane vehicles as compatible for an industrial machine', async () => {
    const machine = (await request(http()).get('/api/v1/catalog/materials')).body.find(
      (m: { code: string }) => m.code === 'industrial_machine',
    );
    const compat = await request(http()).get(
      `/api/v1/catalog/materials/${machine.id}/compatible-vehicles`,
    );
    expect(compat.body.every((v: { hasCrane: boolean }) => v.hasCrane)).toBe(true);
    expect(compat.body.length).toBeGreaterThan(0);
  });

  it('deactivates a vehicle type instead of deleting it', async () => {
    const code = `vt_del_${Date.now()}`;
    const created = await request(http())
      .post('/api/v1/admin/vehicle-types')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ code, name: 'Temp', capacityKg: 1000, bodyType: 'open' });

    const del = await request(http())
      .delete(`/api/v1/admin/vehicle-types/${created.body.id}`)
      .set('Authorization', `Bearer ${superToken}`);
    expect(del.status).toBe(200);
    expect(del.body.isActive).toBe(false);

    // Still present in the admin (include-inactive) list, absent from the public list.
    const publicList = await request(http()).get('/api/v1/catalog/vehicle-types');
    expect(publicList.body.some((v: { code: string }) => v.code === code)).toBe(false);
  });

  it('rejects a duplicate vehicle-type code', async () => {
    const res = await request(http())
      .post('/api/v1/admin/vehicle-types')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ code: 'hydra', name: 'Dup', capacityKg: 1000, bodyType: 'open' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CATALOG_CODE_TAKEN');
  });
});
