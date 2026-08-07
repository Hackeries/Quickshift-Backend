import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AdminRole, AppRole, AuthAudience } from '../auth.constants';
import { ROLES_KEY } from '../auth.decorators';
import { RolesGuard } from '../roles.guard';
import { ErrorCode } from '../../errors/error-codes';

function ctxWithPrincipal(role: unknown): ExecutionContext {
  const req = { principal: role ? { role, audience: AuthAudience.ADMIN } : undefined };
  return {
    switchToHttp: () => ({ getRequest: () => req }),
    getHandler: () => undefined,
    getClass: () => undefined,
  } as unknown as ExecutionContext;
}

function guardRequiring(roles: unknown[]): RolesGuard {
  const reflector = {
    getAllAndOverride: (key: string) => (key === ROLES_KEY ? roles : undefined),
  } as unknown as Reflector;
  return new RolesGuard(reflector);
}

describe('RolesGuard', () => {
  it('allows a route with no @Roles metadata', () => {
    const reflector = { getAllAndOverride: () => undefined } as unknown as Reflector;
    const guard = new RolesGuard(reflector);
    expect(guard.canActivate(ctxWithPrincipal(AppRole.CUSTOMER))).toBe(true);
  });

  it('allows a super_admin on a super_admin-only route', () => {
    const guard = guardRequiring([AdminRole.SUPER_ADMIN]);
    expect(guard.canActivate(ctxWithPrincipal(AdminRole.SUPER_ADMIN))).toBe(true);
  });

  it('BLOCKS an ops admin on a super_admin-only route (the §3 boundary)', () => {
    const guard = guardRequiring([AdminRole.SUPER_ADMIN]);
    expect(() => guard.canActivate(ctxWithPrincipal(AdminRole.OPS))).toThrow(
      expect.objectContaining({ code: ErrorCode.FORBIDDEN }),
    );
  });

  it('BLOCKS a finance admin on a super_admin-only route', () => {
    const guard = guardRequiring([AdminRole.SUPER_ADMIN]);
    expect(() => guard.canActivate(ctxWithPrincipal(AdminRole.FINANCE))).toThrow(
      expect.objectContaining({ code: ErrorCode.FORBIDDEN }),
    );
  });

  it('rejects when there is no authenticated principal', () => {
    const guard = guardRequiring([AdminRole.SUPER_ADMIN]);
    expect(() => guard.canActivate(ctxWithPrincipal(undefined))).toThrow(
      expect.objectContaining({ code: ErrorCode.UNAUTHORIZED }),
    );
  });
});
