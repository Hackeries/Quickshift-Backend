import { Inject, Injectable } from '@nestjs/common';
import { AuthAudience, AppRole, SubjectType } from '../../common/auth/auth.constants';
import { AuditService } from '../../audit/audit.service';
import { IDENTITY_PROVIDER, IdentityProvider } from '../identity/identity-provider.interface';
import { TokenService } from '../tokens/token.service';
import { IssuedSession } from '../tokens/token-payloads';
import { UserService } from '../users/user.service';

interface Meta {
  ip?: string | null;
  userAgent?: string | null;
}

export interface AppLoginResult {
  session: IssuedSession;
  user: { id: string; phone: string; role: AppRole };
}

@Injectable()
export class AppAuthService {
  constructor(
    @Inject(IDENTITY_PROVIDER) private readonly identity: IdentityProvider,
    private readonly users: UserService,
    private readonly tokens: TokenService,
    private readonly audit: AuditService,
  ) {}

  async login(
    identityToken: string,
    role: AppRole | undefined,
    meta: Meta,
  ): Promise<AppLoginResult> {
    const verified = await this.identity.verify(identityToken);
    const user = await this.users.findOrCreateByPhone(verified.phone, verified.providerUid, role);
    await this.users.markLogin(user.id);

    const session = await this.tokens.issueSession(
      {
        subjectId: user.id,
        subjectType: SubjectType.USER,
        role: user.role,
        audience: AuthAudience.APP,
      },
      meta,
    );

    await this.audit.log({
      action: 'app.login',
      actorType: SubjectType.USER,
      actorId: user.id,
      ip: meta.ip ?? null,
    });

    return { session, user: { id: user.id, phone: user.phone, role: user.role } };
  }

  async refresh(refreshToken: string, meta: Meta): Promise<IssuedSession> {
    return this.tokens.rotate(refreshToken, meta);
  }

  async logout(refreshToken: string): Promise<void> {
    await this.tokens.revokeByRefreshToken(refreshToken);
  }
}
