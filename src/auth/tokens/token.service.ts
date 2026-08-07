import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomUUID } from 'node:crypto';
import { IsNull, Repository } from 'typeorm';
import { AuthConfig, AuthTokenAudienceConfig } from '../../config/configuration';
import { AppException } from '../../common/errors/app-exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { AnyRole, AuthAudience, TokenType } from '../../common/auth/auth.constants';
import { RefreshTokenEntity } from '../entities/refresh-token.entity';
import {
  AccessTokenPayload,
  IssuedSession,
  RefreshTokenPayload,
  SubjectPrincipal,
} from './token-payloads';

interface RequestMeta {
  ip?: string | null;
  userAgent?: string | null;
}

/**
 * Owns all token issuance/verification and the refresh-token lifecycle.
 *
 * Security properties (build-brief M2):
 *   - Separate signing secrets per audience (app vs admin).
 *   - Refresh rotation: every refresh issues a new token, marks the old one rotated.
 *   - Reuse detection + family revocation: presenting an already-rotated/revoked refresh
 *     token revokes the entire family (all sessions from that login).
 *   - The raw refresh token is never stored — only its SHA-256 hash.
 */
@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    @InjectRepository(RefreshTokenEntity)
    private readonly refreshRepo: Repository<RefreshTokenEntity>,
  ) {}

  private audienceConfig(audience: AuthAudience): AuthTokenAudienceConfig {
    const auth = this.config.getOrThrow<AuthConfig>('auth');
    return audience === AuthAudience.ADMIN ? auth.admin : auth.app;
  }

  private hash(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  /** Issue a brand-new session (access + refresh) in a fresh family. */
  async issueSession(principal: SubjectPrincipal, meta: RequestMeta = {}): Promise<IssuedSession> {
    return this.mint(principal, randomUUID(), meta);
  }

  /**
   * Rotate a refresh token: verify signature + DB state, detect reuse, issue a new pair in
   * the same family. Self-contained — role/subject are read from the ledger row.
   */
  async rotate(refreshToken: string, meta: RequestMeta = {}): Promise<IssuedSession> {
    const payload = await this.verifyRefresh(refreshToken);

    const row = await this.refreshRepo.findOne({ where: { jti: payload.jti } });
    if (!row) {
      throw new AppException(ErrorCode.REFRESH_INVALID, { message: 'Unknown refresh token.' });
    }

    // Reuse detection: an already-rotated or revoked token reappearing means it was
    // captured - revoke the whole family.
    if (row.rotatedAt || row.revokedAt) {
      await this.revokeFamily(row.familyId, 'refresh_reuse_detected');
      throw new AppException(ErrorCode.REFRESH_REUSED, {
        message: 'Refresh token reuse detected. All sessions for this login were revoked.',
      });
    }

    // Defense-in-depth: the presented token must hash to the stored hash.
    if (row.tokenHash !== this.hash(refreshToken)) {
      await this.revokeFamily(row.familyId, 'refresh_hash_mismatch');
      throw new AppException(ErrorCode.REFRESH_REUSED, {
        message: 'Refresh token mismatch. All sessions for this login were revoked.',
      });
    }

    row.rotatedAt = new Date();
    await this.refreshRepo.save(row);

    return this.mint(
      {
        subjectId: row.subjectId,
        subjectType: row.subjectType,
        role: row.role as AnyRole,
        audience: row.audience,
      },
      row.familyId,
      meta,
    );
  }

  /** Verify an access token for a specific audience; throws mapped auth errors. */
  async verifyAccess(token: string, expectedAudience: AuthAudience): Promise<AccessTokenPayload> {
    const secret = this.audienceConfig(expectedAudience).accessSecret;
    let payload: AccessTokenPayload;
    try {
      payload = await this.jwt.verifyAsync<AccessTokenPayload>(token, { secret });
    } catch (err) {
      if ((err as { name?: string }).name === 'TokenExpiredError') {
        throw new AppException(ErrorCode.TOKEN_EXPIRED, { message: 'Access token expired.' });
      }
      throw new AppException(ErrorCode.TOKEN_INVALID, { message: 'Invalid access token.' });
    }
    if (payload.type !== TokenType.ACCESS) {
      throw new AppException(ErrorCode.TOKEN_INVALID, { message: 'Not an access token.' });
    }
    if (payload.aud !== expectedAudience) {
      throw new AppException(ErrorCode.TOKEN_AUDIENCE_MISMATCH, {
        message: 'Token audience does not match this endpoint.',
      });
    }
    return payload;
  }

  /** Revoke the presented refresh token's family (logout). Best-effort. */
  async revokeByRefreshToken(refreshToken: string): Promise<void> {
    let payload: RefreshTokenPayload;
    try {
      payload = await this.verifyRefresh(refreshToken);
    } catch {
      return;
    }
    const row = await this.refreshRepo.findOne({ where: { jti: payload.jti } });
    if (row) {
      await this.revokeFamily(row.familyId, 'logout');
    }
  }

  async revokeFamily(familyId: string, reason: string): Promise<void> {
    await this.refreshRepo.update(
      { familyId, revokedAt: IsNull() },
      { revokedAt: new Date(), revokedReason: reason },
    );
  }

  // --- internals ---

  private async verifyRefresh(token: string): Promise<RefreshTokenPayload> {
    const decoded = this.jwt.decode<RefreshTokenPayload | null>(token);
    if (!decoded || decoded.type !== TokenType.REFRESH || !decoded.aud) {
      throw new AppException(ErrorCode.REFRESH_INVALID, { message: 'Invalid refresh token.' });
    }
    const secret = this.audienceConfig(decoded.aud).refreshSecret;
    try {
      return await this.jwt.verifyAsync<RefreshTokenPayload>(token, { secret });
    } catch (err) {
      if ((err as { name?: string }).name === 'TokenExpiredError') {
        throw new AppException(ErrorCode.REFRESH_INVALID, { message: 'Refresh token expired.' });
      }
      throw new AppException(ErrorCode.REFRESH_INVALID, { message: 'Invalid refresh token.' });
    }
  }

  private async mint(
    principal: SubjectPrincipal,
    familyId: string,
    meta: RequestMeta,
  ): Promise<IssuedSession> {
    const cfg = this.audienceConfig(principal.audience);
    const jti = randomUUID();

    const accessPayload: AccessTokenPayload = {
      sub: principal.subjectId,
      subjectType: principal.subjectType,
      role: principal.role,
      aud: principal.audience,
      type: TokenType.ACCESS,
    };
    const refreshPayload: RefreshTokenPayload = {
      sub: principal.subjectId,
      subjectType: principal.subjectType,
      aud: principal.audience,
      familyId,
      jti,
      type: TokenType.REFRESH,
    };

    const accessToken = await this.jwt.signAsync(accessPayload, {
      secret: cfg.accessSecret,
      expiresIn: cfg.accessTtl,
    });
    const refreshToken = await this.jwt.signAsync(refreshPayload, {
      secret: cfg.refreshSecret,
      expiresIn: cfg.refreshTtl,
    });

    const expiresAt = this.decodeExpiry(refreshToken);
    await this.refreshRepo.insert({
      jti,
      familyId,
      subjectType: principal.subjectType,
      subjectId: principal.subjectId,
      audience: principal.audience,
      role: principal.role,
      tokenHash: this.hash(refreshToken),
      expiresAt,
      rotatedAt: null,
      revokedAt: null,
      revokedReason: null,
      ip: meta.ip ?? null,
      userAgent: meta.userAgent ?? null,
    });

    return {
      accessToken,
      refreshToken,
      accessExpiresIn: cfg.accessTtl,
      refreshExpiresAt: expiresAt,
    };
  }

  private decodeExpiry(token: string): Date {
    const decoded = this.jwt.decode<{ exp?: number } | null>(token);
    if (decoded?.exp) return new Date(decoded.exp * 1000);
    return new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  }
}
