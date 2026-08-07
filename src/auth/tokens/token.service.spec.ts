import { JwtService } from '@nestjs/jwt';
import { AppException } from '../../common/errors/app-exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { AppRole, AdminRole, AuthAudience, SubjectType } from '../../common/auth/auth.constants';
import { RefreshTokenEntity } from '../entities/refresh-token.entity';
import { TokenService } from './token.service';

const authConfig = {
  admin: {
    accessSecret: 'admin-access',
    refreshSecret: 'admin-refresh',
    accessTtl: '15m',
    refreshTtl: '30d',
  },
  app: {
    accessSecret: 'app-access',
    refreshSecret: 'app-refresh',
    accessTtl: '15m',
    refreshTtl: '30d',
  },
  identityProvider: 'local',
  bootstrapAdmin: { email: 'a@b.c', password: 'x' },
  lockout: { maxAttempts: 5, windowSeconds: 300, durationSeconds: 900 },
};

function makeService() {
  const store = new Map<string, RefreshTokenEntity>();
  const repo = {
    insert: jest.fn(async (row: RefreshTokenEntity) => {
      store.set(row.jti, { ...row });
    }),
    findOne: jest.fn(async ({ where: { jti } }: { where: { jti: string } }) => {
      const r = store.get(jti);
      return r ? { ...r } : null;
    }),
    save: jest.fn(async (row: RefreshTokenEntity) => {
      store.set(row.jti, { ...row });
      return row;
    }),
    update: jest.fn(async (criteria: { familyId: string }, patch: Partial<RefreshTokenEntity>) => {
      for (const r of store.values()) {
        if (r.familyId === criteria.familyId && r.revokedAt == null) {
          r.revokedAt = patch.revokedAt ?? new Date();
          r.revokedReason = patch.revokedReason ?? null;
        }
      }
    }),
  };
  const config = { getOrThrow: (k: string) => (k === 'auth' ? authConfig : undefined) };
  const service = new TokenService(new JwtService({}), config as never, repo as never);
  return { service, store, repo };
}

const appPrincipal = {
  subjectId: 'user-1',
  subjectType: SubjectType.USER,
  role: AppRole.DRIVER,
  audience: AuthAudience.APP,
};

describe('TokenService', () => {
  it('issues a session and persists a single active refresh row', async () => {
    const { service, store } = makeService();
    const session = await service.issueSession(appPrincipal);

    expect(session.accessToken).toBeTruthy();
    expect(session.refreshToken).toBeTruthy();
    expect(store.size).toBe(1);
    const row = [...store.values()][0];
    expect(row.rotatedAt).toBeNull();
    expect(row.revokedAt).toBeNull();
    expect(row.role).toBe(AppRole.DRIVER);
  });

  it('verifies an access token for its own audience and carries the role', async () => {
    const { service } = makeService();
    const session = await service.issueSession(appPrincipal);
    const payload = await service.verifyAccess(session.accessToken, AuthAudience.APP);
    expect(payload.sub).toBe('user-1');
    expect(payload.role).toBe(AppRole.DRIVER);
  });

  it('rejects an app access token presented on the admin audience (secret isolation)', async () => {
    const { service } = makeService();
    const session = await service.issueSession(appPrincipal);
    await expect(
      service.verifyAccess(session.accessToken, AuthAudience.ADMIN),
    ).rejects.toMatchObject({
      code: ErrorCode.TOKEN_INVALID,
    });
  });

  it('rotates a refresh token: old row marked rotated, new active row issued', async () => {
    const { service, store } = makeService();
    const first = await service.issueSession(appPrincipal);
    const second = await service.rotate(first.refreshToken);

    expect(second.refreshToken).not.toBe(first.refreshToken);
    const rows = [...store.values()];
    expect(rows.length).toBe(2);
    expect(rows.filter((r) => r.rotatedAt !== null).length).toBe(1); // old one rotated
    expect(rows.filter((r) => r.rotatedAt === null && r.revokedAt === null).length).toBe(1); // new active
  });

  it('detects reuse of a rotated refresh token and revokes the entire family', async () => {
    const { service, store } = makeService();
    const first = await service.issueSession(appPrincipal);
    await service.rotate(first.refreshToken); // legitimate rotation

    // Attacker replays the original (now-rotated) refresh token.
    await expect(service.rotate(first.refreshToken)).rejects.toMatchObject({
      code: ErrorCode.REFRESH_REUSED,
    });

    // Every token in the family is now revoked.
    const rows = [...store.values()];
    expect(rows.every((r) => r.revokedAt !== null)).toBe(true);
  });

  it('after family revocation, the freshly-rotated token is also rejected', async () => {
    const { service } = makeService();
    const first = await service.issueSession(appPrincipal);
    const second = await service.rotate(first.refreshToken);
    await service.rotate(first.refreshToken).catch(() => undefined); // triggers family revoke

    await expect(service.rotate(second.refreshToken)).rejects.toMatchObject({
      code: ErrorCode.REFRESH_REUSED,
    });
  });

  it('rejects an unknown refresh token', async () => {
    const { service } = makeService();
    // A token signed with the right secret but never stored (jti not in the ledger).
    const jwt = new JwtService({});
    const fake = await jwt.signAsync(
      { sub: 'x', subjectType: 'user', aud: 'app', familyId: 'f', jti: 'nope', type: 'refresh' },
      { secret: authConfig.app.refreshSecret, expiresIn: '30d' },
    );
    await expect(service.rotate(fake)).rejects.toBeInstanceOf(AppException);
  });

  it('issues admin sessions under the admin audience', async () => {
    const { service } = makeService();
    const session = await service.issueSession({
      subjectId: 'admin-1',
      subjectType: SubjectType.ADMIN,
      role: AdminRole.SUPER_ADMIN,
      audience: AuthAudience.ADMIN,
    });
    const payload = await service.verifyAccess(session.accessToken, AuthAudience.ADMIN);
    expect(payload.role).toBe(AdminRole.SUPER_ADMIN);
    expect(payload.aud).toBe(AuthAudience.ADMIN);
  });
});
