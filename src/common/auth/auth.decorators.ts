import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import { AnyRole, AuthAudience } from './auth.constants';

export const ROLES_KEY = 'quickshift:roles';
export const AUDIENCE_KEY = 'quickshift:audience';
export const PUBLIC_KEY = 'quickshift:public';

/** Restrict a route/controller to specific roles (checked after JWT auth). */
export const Roles = (...roles: AnyRole[]) => SetMetadata(ROLES_KEY, roles);

/** Require the token's audience to match (app vs admin). Enforced by the JWT guard. */
export const Audience = (audience: AuthAudience) => SetMetadata(AUDIENCE_KEY, audience);

/** Mark a route as not requiring authentication. */
export const Public = () => SetMetadata(PUBLIC_KEY, true);

export interface AuthPrincipal {
  subjectId: string;
  subjectType: string;
  role: AnyRole;
  audience: AuthAudience;
}

/** Inject the authenticated principal resolved by the JWT guard. */
export const CurrentPrincipal = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthPrincipal | undefined => {
    const req = ctx.switchToHttp().getRequest();
    return req.principal;
  },
);
