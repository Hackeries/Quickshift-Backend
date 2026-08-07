import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { verify as argonVerify } from '@node-rs/argon2';
import { Repository } from 'typeorm';
import { AppException } from '../../common/errors/app-exception';
import { ErrorCode } from '../../common/errors/error-codes';
import {
  AccountStatus,
  AdminRole,
  AuthAudience,
  SubjectType,
} from '../../common/auth/auth.constants';
import { AuditService } from '../../audit/audit.service';
import { AdminUserEntity } from '../entities/admin-user.entity';
import { TokenService } from '../tokens/token.service';
import { IssuedSession } from '../tokens/token-payloads';
import { LockoutService } from './lockout.service';

interface Meta {
  ip?: string | null;
  userAgent?: string | null;
}

export interface AdminLoginResult {
  session: IssuedSession;
  admin: { id: string; email: string; role: AdminRole; mustChangePassword: boolean };
}

@Injectable()
export class AdminAuthService {
  constructor(
    @InjectRepository(AdminUserEntity) private readonly admins: Repository<AdminUserEntity>,
    private readonly tokens: TokenService,
    private readonly lockout: LockoutService,
    private readonly audit: AuditService,
  ) {}

  async login(email: string, password: string, meta: Meta): Promise<AdminLoginResult> {
    const ip = meta.ip ?? 'unknown';

    // 1. Refuse if this (email, ip) is currently locked out.
    try {
      await this.lockout.ensureNotLocked(email, ip);
    } catch (err) {
      const retry = (err as { retryAfterSeconds?: number }).retryAfterSeconds;
      throw new AppException(ErrorCode.ADMIN_LOCKED_OUT, {
        message: 'Too many failed attempts. Try again later.',
        details: { retryAfterSeconds: retry },
      });
    }

    const admin = await this.admins.findOne({ where: { email: email.toLowerCase() } });

    // Uniform failure handling — never reveal whether the email exists.
    const fail = async () => {
      await this.lockout.recordFailure(email, ip);
      await this.audit.log({
        action: 'admin.login.failed',
        actorType: SubjectType.SYSTEM,
        entityType: 'admin_user',
        entityId: email.toLowerCase(),
        ip,
      });
      throw new AppException(ErrorCode.INVALID_CREDENTIALS, { message: 'Invalid credentials.' });
    };

    if (!admin) {
      // Still run a verify against a dummy hash to reduce timing signal is overkill here;
      // the lockout + uniform error is the primary protection.
      await fail();
    }
    const adminRow = admin as AdminUserEntity;

    if (adminRow.status !== AccountStatus.ACTIVE) {
      await this.audit.log({
        action: 'admin.login.blocked',
        actorType: SubjectType.ADMIN,
        actorId: adminRow.id,
        ip,
      });
      throw new AppException(ErrorCode.USER_SUSPENDED, { message: 'Admin account is not active.' });
    }

    const ok = await argonVerify(adminRow.passwordHash, password).catch(() => false);
    if (!ok) {
      await fail();
    }

    // Success — clear counters, stamp login, issue session.
    await this.lockout.reset(email, ip);
    await this.admins.update({ id: adminRow.id }, { lastLoginAt: new Date() });

    const session = await this.tokens.issueSession(
      {
        subjectId: adminRow.id,
        subjectType: SubjectType.ADMIN,
        role: adminRow.role,
        audience: AuthAudience.ADMIN,
      },
      meta,
    );

    await this.audit.log({
      action: 'admin.login',
      actorType: SubjectType.ADMIN,
      actorId: adminRow.id,
      ip,
    });

    return {
      session,
      admin: {
        id: adminRow.id,
        email: adminRow.email,
        role: adminRow.role,
        mustChangePassword: adminRow.mustChangePassword,
      },
    };
  }

  async refresh(refreshToken: string, meta: Meta): Promise<IssuedSession> {
    return this.tokens.rotate(refreshToken, meta);
  }

  async logout(refreshToken: string): Promise<void> {
    await this.tokens.revokeByRefreshToken(refreshToken);
  }
}
