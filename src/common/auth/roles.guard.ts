import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AppException } from '../errors/app-exception';
import { ErrorCode } from '../errors/error-codes';
import { AnyRole } from './auth.constants';
import { AuthPrincipal, ROLES_KEY } from './auth.decorators';

/**
 * Enforces @Roles. Runs after JwtAuthGuard, so the principal (with its DB-authoritative
 * role) is already attached. This is the server-side boundary the spec insists on — e.g.
 * Ops/Support is blocked from pricing/commission routes here, not just hidden in the UI.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<AnyRole[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required || required.length === 0) return true;

    const req = context.switchToHttp().getRequest();
    const principal = req.principal as AuthPrincipal | undefined;
    if (!principal) {
      throw new AppException(ErrorCode.UNAUTHORIZED, { message: 'Not authenticated.' });
    }
    if (!required.includes(principal.role)) {
      throw new AppException(ErrorCode.FORBIDDEN, {
        message: 'You do not have permission to perform this action.',
      });
    }
    return true;
  }
}
