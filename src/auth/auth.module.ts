import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { AuthConfig } from '../config/configuration';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { RolesGuard } from '../common/auth/roles.guard';
import { AdminUserEntity } from './entities/admin-user.entity';
import { RefreshTokenEntity } from './entities/refresh-token.entity';
import { UserEntity } from './entities/user.entity';
import { TokenService } from './tokens/token.service';
import { SubjectStatusService } from './subject-status.service';
import { UserService } from './users/user.service';
import { AppAuthService } from './app-auth/app-auth.service';
import { AppAuthController } from './app-auth/app-auth.controller';
import { AdminAuthService } from './admin-auth/admin-auth.service';
import { AdminAuthController } from './admin-auth/admin-auth.controller';
import { LockoutService } from './admin-auth/lockout.service';
import { MeController } from './me/me.controller';
import { IDENTITY_PROVIDER } from './identity/identity-provider.interface';
import { LocalIdentityProvider } from './identity/local-identity.provider';
import { FirebaseIdentityProvider } from './identity/firebase-identity.provider';

@Module({
  imports: [
    TypeOrmModule.forFeature([UserEntity, AdminUserEntity, RefreshTokenEntity]),
    // Register JwtModule with no fixed secret; TokenService supplies per-audience secrets
    // on each sign/verify call.
    JwtModule.register({}),
    AuditModule,
  ],
  controllers: [AppAuthController, AdminAuthController, MeController],
  providers: [
    TokenService,
    SubjectStatusService,
    UserService,
    AppAuthService,
    AdminAuthService,
    LockoutService,
    LocalIdentityProvider,
    FirebaseIdentityProvider,
    JwtAuthGuard,
    RolesGuard,
    // Select the identity provider by config (local in dev/test, firebase in prod).
    {
      provide: IDENTITY_PROVIDER,
      inject: [ConfigService, LocalIdentityProvider, FirebaseIdentityProvider],
      useFactory: (
        config: ConfigService,
        local: LocalIdentityProvider,
        firebase: FirebaseIdentityProvider,
      ) => {
        const which = config.getOrThrow<AuthConfig>('auth').identityProvider;
        return which === 'firebase' ? firebase : local;
      },
    },
  ],
  exports: [TokenService, SubjectStatusService, JwtAuthGuard, RolesGuard, TypeOrmModule],
})
export class AuthModule {}
