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

export interface DispatchConfig {
  radiusKm: number;
  acceptanceWindowSeconds: number;
  maxAttempts: number;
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

export interface AuthTokenAudienceConfig {
  accessSecret: string;
  refreshSecret: string;
  accessTtl: string;
  refreshTtl: string;
}

export interface AuthConfig {
  admin: AuthTokenAudienceConfig;
  app: AuthTokenAudienceConfig;
  identityProvider: 'local' | 'firebase';
  bootstrapAdmin: { email: string; password: string };
  lockout: { maxAttempts: number; windowSeconds: number; durationSeconds: number };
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

  // Dispatch operational tunables (NOT spec pricing/compliance numbers — safe defaults,
  // overridable per environment). Radius/window/attempts govern how offers are made.
  dispatch: {
    radiusKm: parseInt(process.env.DISPATCH_RADIUS_KM ?? '15', 10),
    acceptanceWindowSeconds: parseInt(process.env.DISPATCH_ACCEPTANCE_WINDOW_SECONDS ?? '30', 10),
    maxAttempts: parseInt(process.env.DISPATCH_MAX_ATTEMPTS ?? '8', 10),
  } as DispatchConfig,

  payments: {
    mode: (process.env.PAYMENTS_MODE ?? 'test') as 'test' | 'live',
    provider: process.env.PAYMENTS_PROVIDER ?? 'razorpay',
    webhookSecret: process.env.PAYMENTS_WEBHOOK_SECRET ?? '',
    requirePrepayment: (process.env.PAYMENTS_REQUIRE_PREPAYMENT ?? 'false') === 'true',
  },

  maps: {
    // Google Distance Matrix API key. When unset, distance falls back to a road-factored
    // haversine estimate computed server-side (still uncheatable — never the client's number).
    apiKey: process.env.GOOGLE_MAPS_API_KEY ?? '',
    // Multiplier applied to straight-line distance to approximate road distance in the fallback.
    roadFactor: parseFloat(process.env.DISTANCE_ROAD_FACTOR ?? '1.3'),
    // Cache TTL for resolved distances (seconds).
    cacheTtlSeconds: parseInt(process.env.DISTANCE_CACHE_TTL_SECONDS ?? '86400', 10),
    // Reject a client-declared distance that is below this fraction of the computed distance.
    minClientFraction: parseFloat(process.env.DISTANCE_MIN_CLIENT_FRACTION ?? '0.7'),
  },

  auth: {
    admin: {
      accessSecret: process.env.JWT_ACCESS_SECRET ?? 'dev-access-secret-change-me',
      refreshSecret: process.env.JWT_REFRESH_SECRET ?? 'dev-refresh-secret-change-me',
      accessTtl: process.env.JWT_ACCESS_TTL ?? '15m',
      refreshTtl: process.env.JWT_REFRESH_TTL ?? '30d',
    },
    app: {
      accessSecret: process.env.JWT_APP_ACCESS_SECRET ?? 'dev-app-access-secret-change-me',
      refreshSecret: process.env.JWT_APP_REFRESH_SECRET ?? 'dev-app-refresh-secret-change-me',
      accessTtl: process.env.JWT_APP_ACCESS_TTL ?? '15m',
      refreshTtl: process.env.JWT_APP_REFRESH_TTL ?? '30d',
    },
    identityProvider: (process.env.AUTH_IDENTITY_PROVIDER ?? 'local') as 'local' | 'firebase',
    bootstrapAdmin: {
      email: process.env.BOOTSTRAP_ADMIN_EMAIL ?? 'admin@quickshift.local',
      password: process.env.BOOTSTRAP_ADMIN_PASSWORD ?? 'ChangeMe!Bootstrap1',
    },
    lockout: {
      maxAttempts: parseInt(process.env.ADMIN_LOCKOUT_MAX_ATTEMPTS ?? '5', 10),
      windowSeconds: parseInt(process.env.ADMIN_LOCKOUT_WINDOW_SECONDS ?? '300', 10),
      durationSeconds: parseInt(process.env.ADMIN_LOCKOUT_DURATION_SECONDS ?? '900', 10),
    },
  } as AuthConfig,
});
