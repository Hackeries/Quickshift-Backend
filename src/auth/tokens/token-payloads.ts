import { AnyRole, AuthAudience, SubjectType, TokenType } from '../../common/auth/auth.constants';

export interface AccessTokenPayload {
  sub: string; // subject id (user or admin)
  subjectType: SubjectType;
  role: AnyRole;
  aud: AuthAudience;
  type: TokenType.ACCESS;
}

export interface RefreshTokenPayload {
  sub: string;
  subjectType: SubjectType;
  aud: AuthAudience;
  familyId: string;
  jti: string;
  type: TokenType.REFRESH;
}

export interface IssuedSession {
  accessToken: string;
  refreshToken: string;
  accessExpiresIn: string;
  refreshExpiresAt: Date;
}

export interface SubjectPrincipal {
  subjectId: string;
  subjectType: SubjectType;
  role: AnyRole;
  audience: AuthAudience;
}
