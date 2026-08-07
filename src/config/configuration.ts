/**
 * Typed configuration factory.
 *
 * Groups validated env vars into cohesive namespaces so feature modules inject a small,
 * typed slice (e.g. `config.get('database')`) instead of reaching for raw `process.env`.
 * Validation has already happened in env.validation.ts before this runs.
 */
export interface DatabaseConfig {
  host: string;
  port: number;
  username: string;
  password: string;
  database: string;
  ssl: boolean;
  logging: boolean;
}

export interface RedisConfig {
  host: string;
  port: number;
  password?: string;
}

export interface AppConfig {
  env: string;
  port: number;
  apiPrefix: string;
  corsOrigins: string[];
  bodyLimit: string;
  logLevel: string;
}

export interface RateLimitConfig {
  ttlSeconds: number;
  max: number;
}

export interface IdempotencyConfig {
  ttlHours: number;
}

const toBool = (v: unknown): boolean => v === true || v === 'true';

export default () => ({
  app: {
    env: process.env.NODE_ENV ?? 'development',
    port: parseInt(process.env.PORT ?? '3000', 10),
    apiPrefix: process.env.API_PREFIX ?? 'api',
    corsOrigins: (process.env.CORS_ORIGINS ?? '*')
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean),
    bodyLimit: process.env.BODY_LIMIT ?? '1mb',
    logLevel: process.env.LOG_LEVEL ?? 'info',
  } as AppConfig,

  rateLimit: {
    ttlSeconds: parseInt(process.env.RATE_LIMIT_TTL_SECONDS ?? '60', 10),
    max: parseInt(process.env.RATE_LIMIT_MAX ?? '120', 10),
  } as RateLimitConfig,

  idempotency: {
    ttlHours: parseInt(process.env.IDEMPOTENCY_TTL_HOURS ?? '24', 10),
  } as IdempotencyConfig,

  database: {
    host: process.env.DB_HOST ?? 'localhost',
    port: parseInt(process.env.DB_PORT ?? '5432', 10),
    username: process.env.DB_USERNAME ?? 'quickshift',
    password: process.env.DB_PASSWORD ?? 'quickshift',
    database: process.env.DB_NAME ?? 'quickshift',
    ssl: toBool(process.env.DB_SSL),
    logging: toBool(process.env.DB_LOGGING),
  } as DatabaseConfig,

  redis: {
    host: process.env.REDIS_HOST ?? 'localhost',
    port: parseInt(process.env.REDIS_PORT ?? '6379', 10),
    password: process.env.REDIS_PASSWORD || undefined,
  } as RedisConfig,
});
