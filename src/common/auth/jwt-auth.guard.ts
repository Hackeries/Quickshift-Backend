import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { requestContext } from '../context/request-context';
import { AppException } from '../errors/app-exception';
import { ErrorCode } from '../errors/error-codes';
import { AccountStatus, AuthAudience, SubjectType } from './auth.constants';
import { AUDIENCE_KEY, PUBLIC_KEY } from './auth.decorators';
import { TokenService } from '../../auth/tokens/token.service';
import { SubjectStatusService } from '../../auth/subject-status.service';

/**
 * Authenticates a request from its bearer access token.
 *
 *   1. Skips routes marked @Public.
 *   2. Enforces @Audience (if declared) BEFORE signature verification, so an app token on
 *      an admin route fails with TOKEN_AUDIENCE_MISMATCH rather than a generic error.
 *   3. Verifies the signature with the correct per-audience secret.
 *   4. Re-resolves the subject's live role + status from the DB — a suspended account is
 *      rejected even with a valid token, and role is taken from the DB, not the claim.
 *   5. Attaches the resolved principal to the request and the ALS context (for audit).
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokenService: TokenService,
    private readonly subjectStatus: SubjectStatusService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const req = context.switchToHttp().getRequest<Request>();
    const token = this.extractBearer(req);
    if (!token) {
      throw new AppException(ErrorCode.UNAUTHORIZED, { message: 'Missing bearer token.' });
    }

    const requiredAudience = this.reflector.getAllAndOverride<AuthAudience | undefined>(
      AUDIENCE_KEY,
      [context.getHandler(), context.getClass()],
    );

    // Read the token's own audience (unverified) to select the verification secret and to
    // give a precise audience-mismatch error.
    const claimedAudience = this.readAudience(token);
    if (requiredAudience && claimedAudience !== requiredAudience) {
      throw new AppException(ErrorCode.TOKEN_AUDIENCE_MISMATCH, {
        message: 'Token audience does not match this endpoint.',
      });
    }

    const payload = await this.tokenService.verifyAccess(token, claimedAudience);

    const resolved = await this.subjectStatus.resolve(
      payload.subjectType as SubjectType,
      payload.sub,
    );
    if (!resolved) {
      throw new AppException(ErrorCode.UNAUTHORIZED, { message: 'Account no longer exists.' });
    }
    if (resolved.status !== AccountStatus.ACTIVE) {
      throw new AppException(ErrorCode.USER_SUSPENDED, {
        message: 'Account is suspended or blocked.',
      });
    }

    const principal = {
      subjectId: payload.sub,
      subjectType: payload.subjectType,
      role: resolved.role, // DB is authoritative
      audience: payload.aud,
    };
    (req as Request & { principal?: unknown }).principal = principal;

    // Enrich the ALS context so the audit log can attribute actions to this principal.
    const store = requestContext.getStore();
    if (store) {
      store.actorId = principal.subjectId;
      store.actorType = principal.subjectType;
    }

    return true;
  }

  private extractBearer(req: Request): string | null {
    const header = req.headers.authorization;
    if (!header) return null;
    const [scheme, value] = header.split(' ');
    if (scheme?.toLowerCase() !== 'bearer' || !value) return null;
    return value.trim();
  }

  private readAudience(token: string): AuthAudience {
    // Decode without verifying just to route to the correct secret; the signature is
    // verified immediately afterwards.
    const parts = token.split('.');
    if (parts.length !== 3) {
      throw new AppException(ErrorCode.TOKEN_INVALID, { message: 'Malformed token.' });
    }
    try {
      const json = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
      const aud = json?.aud;
      if (aud === AuthAudience.APP || aud === AuthAudience.ADMIN) return aud;
    } catch {
      // fall through
    }
    throw new AppException(ErrorCode.TOKEN_INVALID, { message: 'Token audience missing.' });
  }
}
