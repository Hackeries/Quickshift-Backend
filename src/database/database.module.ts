import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BaseEntity } from '../common/database/base.entity';
import { IdempotencyKeyEntity } from '../common/idempotency/idempotency-key.entity';
import { UserEntity } from '../auth/entities/user.entity';
import { AdminUserEntity } from '../auth/entities/admin-user.entity';
import { RefreshTokenEntity } from '../auth/entities/refresh-token.entity';
import { AuditLogEntity } from '../audit/audit-log.entity';
import { DatabaseConfig } from '../config/configuration';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const db = config.getOrThrow<DatabaseConfig>('database');
        return {
          type: 'postgres',
          host: db.host,
          port: db.port,
          username: db.username,
          password: db.password,
          database: db.database,
          ssl: db.ssl ? { rejectUnauthorized: false } : false,
          logging: db.logging,
          synchronize: false, // never — migrations only
          autoLoadEntities: false,
          entities: [
            BaseEntity,
            IdempotencyKeyEntity,
            UserEntity,
            AdminUserEntity,
            RefreshTokenEntity,
            AuditLogEntity,
          ],
          migrationsRun: false, // migrations are run explicitly via the CLI
        };
      },
    }),
  ],
})
export class DatabaseModule {}
