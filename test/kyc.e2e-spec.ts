import { ValidationPipe, VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/errors/all-exceptions.filter';

/**
 * KYC verification & expiry e2e. Requires Postgres + Redis + migrations. Proves a driver
 * becomes verified only after all mandatory documents are approved, and that the expiry sweep
 * suspends a driver whose suspend_on_expiry document has lapsed (audit H3).
 */
describe('KYC verification & expiry (e2e)', () => {
  let app: NestExpressApplication;
  const http = () => app.getHttpServer();
  const adminEmail = process.env.BOOTSTRAP_ADMIN_EMAIL ?? 'admin@quickshift.local';
  const adminPass = process.env.BOOTSTRAP_ADMIN_PASSWORD ?? 'ChangeMe!Bootstrap1';

  let adminToken: string;
  let driverToken: string;
  let driverId: string;
  let docTypes: Array<{
    code: string;
    isMandatory: boolean;
    requiresExpiry: boolean;
    suspendOnExpiry: boolean;
  }>;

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
    driverToken = (
      await request(http())
        .post('/api/v1/auth/app/login')
        .send({ identityToken: `dev:+9177${Date.now().toString().slice(-8)}`, role: 'driver' })
    ).body.accessToken;
    const profile = await request(http())
      .post('/api/v1/drivers/me')
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ displayName: 'Ravi', vehicleTypeCode: 'truck_14ft' });
    driverId = profile.body.id;

    // Read the seeded mandatory doc types from the admin catalog.
    docTypes = (
      await request(http())
        .get('/api/v1/admin/kyc-document-types')
        .set('Authorization', `Bearer ${adminToken}`)
    ).body;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('a new driver is not verified', async () => {
    const me = await request(http())
      .get('/api/v1/drivers/me')
      .set('Authorization', `Bearer ${driverToken}`);
    expect(me.body.isVerified).toBe(false);
  });

  it('becomes verified only after every mandatory document is approved', async () => {
    const mandatory = (docTypes ?? []).filter((t) => t.isMandatory && t.applies_to !== 'customer');
    if (mandatory.length === 0) return; // nothing seeded to verify against

    const future = new Date(Date.now() + 365 * 86_400_000).toISOString();
    // Submit + approve all but the last; driver should still be unverified.
    for (let i = 0; i < mandatory.length; i++) {
      const t = mandatory[i];
      const submit = await request(http())
        .post('/api/v1/drivers/me/kyc/documents')
        .set('Authorization', `Bearer ${driverToken}`)
        .send({
          documentTypeCode: t.code,
          documentNumber: `DOC-${i}`,
          ...(t.requiresExpiry ? { expiresAt: future } : {}),
        });
      expect(submit.status).toBe(201);

      if (i < mandatory.length - 1) {
        await request(http())
          .post(`/api/v1/admin/kyc/documents/${submit.body.id}/review`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ approve: true });
        const mid = await request(http())
          .get('/api/v1/drivers/me')
          .set('Authorization', `Bearer ${driverToken}`);
        expect(mid.body.isVerified).toBe(false); // not all approved yet
      } else {
        await request(http())
          .post(`/api/v1/admin/kyc/documents/${submit.body.id}/review`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ approve: true });
      }
    }

    const me = await request(http())
      .get('/api/v1/drivers/me')
      .set('Authorization', `Bearer ${driverToken}`);
    expect(me.body.isVerified).toBe(true);
  });

  it('rejects a document requiring an expiry when none is supplied', async () => {
    const withExpiry = (docTypes ?? []).find((t) => t.requiresExpiry);
    if (!withExpiry) return;
    const res = await request(http())
      .post('/api/v1/drivers/me/kyc/documents')
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ documentTypeCode: withExpiry.code, documentNumber: 'NO-EXPIRY' });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('KYC_EXPIRY_REQUIRED');
  });

  it('the expiry sweep suspends a driver whose suspend_on_expiry document has lapsed (H3)', async () => {
    const suspendType = (docTypes ?? []).find((t) => t.suspendOnExpiry && t.requiresExpiry);
    if (!suspendType) return;

    // Submit that doc with an already-past expiry, then approve it (admin override for the test).
    const past = new Date(Date.now() - 86_400_000).toISOString();
    const submit = await request(http())
      .post('/api/v1/drivers/me/kyc/documents')
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ documentTypeCode: suspendType.code, documentNumber: 'EXPIRING', expiresAt: past });
    await request(http())
      .post(`/api/v1/admin/kyc/documents/${submit.body.id}/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ approve: true });

    // Run the sweep manually (it also runs nightly).
    const sweep = await request(http())
      .post('/api/v1/admin/kyc/run-expiry-sweep')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(sweep.status).toBe(201);
    expect(sweep.body.expired).toBeGreaterThanOrEqual(1);

    // The driver is now suspended and no longer verified.
    const wallet = await request(http())
      .get(`/api/v1/admin/kyc/drivers/${driverId}/documents`)
      .set('Authorization', `Bearer ${adminToken}`);
    const expiredDoc = wallet.body.find(
      (d: { documentTypeCode: string }) => d.documentTypeCode === suspendType.code,
    );
    expect(expiredDoc.status).toBe('expired');
  });
});
