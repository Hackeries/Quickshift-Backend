import { config as loadEnv } from 'dotenv';
import { DataSource, DataSourceOptions } from 'typeorm';
import { BaseEntity } from '../common/database/base.entity';
import { IdempotencyKeyEntity } from '../common/idempotency/idempotency-key.entity';
import { UserEntity } from '../auth/entities/user.entity';
import { AdminUserEntity } from '../auth/entities/admin-user.entity';
import { RefreshTokenEntity } from '../auth/entities/refresh-token.entity';
import { AuditLogEntity } from '../audit/audit-log.entity';

// Load .env for the standalone migration CLI (the Nest app loads env via ConfigModule).
loadEnv();

const toBool = (v: string | undefined): boolean => v === 'true';

/**
 * Single source of truth for TypeORM configuration, shared by:
 *   - the Nest app (imported in DatabaseModule), and
 *   - the TypeORM CLI for migrations (`npm run migration:run`).
 *
 * `synchronize` is hard-wired to false everywhere — schema changes only ever go through
 * explicit, reviewed migrations. There is intentionally no auto-sync path, even in dev.
 */
export const dataSourceOptions: DataSourceOptions = {
  type: 'postgres',
  host: process.env.DB_HOST ?? 'localhost',
  port: parseInt(process.env.DB_PORT ?? '5432', 10),
  username: process.env.DB_USERNAME ?? 'quickshift',
  password: process.env.DB_PASSWORD ?? 'quickshift',
  database: process.env.DB_NAME ?? 'quickshift',
  ssl: toBool(process.env.DB_SSL) ? { rejectUnauthorized: false } : false,
  logging: toBool(process.env.DB_LOGGING),
  synchronize: false,
  // Entities are registered explicitly (no glob) so the build output and ts-node CLI
  // resolve them identically. New entities are appended here as milestones add them.
  entities: [
    BaseEntity,
    IdempotencyKeyEntity,
    UserEntity,
    AdminUserEntity,
    RefreshTokenEntity,
    AuditLogEntity,
  ],
  migrations: [__dirname + '/migrations/*.{ts,js}'],
  migrationsTableName: 'typeorm_migrations',
};

const dataSource = new DataSource(dataSourceOptions);
export default dataSource;
