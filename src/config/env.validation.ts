import * as Joi from 'joi';

/**
 * Environment validation schema.
 *
 * Design rule (Master Spec §8 + build brief non-negotiables):
 *   - Development must NEVER block on external credentials — every provider has a
 *     safe local default, and dev DB/Redis values point at the docker-compose services.
 *   - Production fails closed — secrets and external URLs are REQUIRED when
 *     NODE_ENV=production, so a misconfigured prod boot aborts instead of running
 *     with insecure defaults.
 *
 * Provider credentials (Firebase, Google Maps, FCM, S3, payments, GSTN) are optional
 * everywhere for now; the modules that consume them arrive in later milestones and
 * carry their own local-default providers. They are declared here so the schema is the
 * single source of truth for configuration.
 */

const requiredInProd = (schema: Joi.Schema, devDefault: string | number | boolean) =>
  Joi.when('NODE_ENV', {
    is: 'production',
    then: schema.required(),
    otherwise: schema.default(devDefault),
  });

export const envValidationSchema = Joi.object({
  NODE_ENV: Joi.string().valid('development', 'test', 'production').default('development'),
  PORT: Joi.number().port().default(3000),
  API_PREFIX: Joi.string().default('api'),

  // --- Logging ---
  LOG_LEVEL: Joi.string()
    .valid('fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent')
    .default('info'),

  // --- CORS ---
  // Comma-separated allowlist. In dev, default to permissive localhost origins.
  CORS_ORIGINS: Joi.string().default('*'),

  // --- Rate limiting (global default; tightened per-route in later milestones) ---
  RATE_LIMIT_TTL_SECONDS: Joi.number().integer().min(1).default(60),
  RATE_LIMIT_MAX: Joi.number().integer().min(1).default(120),

  // --- Body size limit ---
  BODY_LIMIT: Joi.string().default('1mb'),

  // --- Idempotency ---
  IDEMPOTENCY_TTL_HOURS: Joi.number().integer().min(1).default(24),

  // --- PostgreSQL / PostGIS ---
  // Defaults match docker-compose so `docker-compose up` + `npm run migration:run` works out of the box.
  DB_HOST: Joi.string().default('localhost'),
  DB_PORT: Joi.number().port().default(5432),
  DB_USERNAME: requiredInProd(Joi.string(), 'quickshift'),
  DB_PASSWORD: requiredInProd(Joi.string(), 'quickshift'),
  DB_NAME: requiredInProd(Joi.string(), 'quickshift'),
  DB_SSL: Joi.boolean().default(false),
  DB_LOGGING: Joi.boolean().default(false),

  // --- Redis (used by BullMQ + throttler storage + realtime later) ---
  REDIS_HOST: Joi.string().default('localhost'),
  REDIS_PORT: Joi.number().port().default(6379),
  DISPATCH_RADIUS_KM: Joi.number().min(1).default(15),
  DISPATCH_ACCEPTANCE_WINDOW_SECONDS: Joi.number().min(5).default(30),
  DISPATCH_MAX_ATTEMPTS: Joi.number().min(1).default(8),
  REDIS_PASSWORD: Joi.string().allow('').optional(),

  // --- Admin auth secrets (consumed in Milestone 2; validated now so prod fails closed) ---
  JWT_ACCESS_SECRET: requiredInProd(Joi.string().min(16), 'dev-access-secret-change-me'),
  JWT_REFRESH_SECRET: requiredInProd(Joi.string().min(16), 'dev-refresh-secret-change-me'),
  JWT_ACCESS_TTL: Joi.string().default('15m'),
  JWT_REFRESH_TTL: Joi.string().default('30d'),

  // --- App-user auth secrets (separate audience — an app token must never sign/verify as admin) ---
  JWT_APP_ACCESS_SECRET: requiredInProd(Joi.string().min(16), 'dev-app-access-secret-change-me'),
  JWT_APP_REFRESH_SECRET: requiredInProd(Joi.string().min(16), 'dev-app-refresh-secret-change-me'),
  JWT_APP_ACCESS_TTL: Joi.string().default('15m'),
  JWT_APP_REFRESH_TTL: Joi.string().default('30d'),

  // --- Identity provider for app-user OTP (Firebase in prod; local stub in dev/test) ---
  AUTH_IDENTITY_PROVIDER: Joi.string().valid('local', 'firebase').default('local'),

  // --- Bootstrap Super Admin (created by seed migration if no super admin exists) ---
  BOOTSTRAP_ADMIN_EMAIL: requiredInProd(
    Joi.string().email({ tlds: { allow: false } }),
    'admin@quickshift.local',
  ),
  BOOTSTRAP_ADMIN_PASSWORD: requiredInProd(Joi.string().min(12), 'ChangeMe!Bootstrap1'),

  // --- Admin login lockout (brute-force protection) ---
  ADMIN_LOCKOUT_MAX_ATTEMPTS: Joi.number().integer().min(1).default(5),
  ADMIN_LOCKOUT_WINDOW_SECONDS: Joi.number().integer().min(1).default(300),
  ADMIN_LOCKOUT_DURATION_SECONDS: Joi.number().integer().min(1).default(900),

  // --- External provider credentials (all optional for now; local defaults used in dev) ---
  FIREBASE_PROJECT_ID: Joi.string().allow('').optional(),
  FIREBASE_CLIENT_EMAIL: Joi.string().allow('').optional(),
  FIREBASE_PRIVATE_KEY: Joi.string().allow('').optional(),
  GOOGLE_MAPS_API_KEY: Joi.string().allow('').optional(),
  FCM_SERVER_KEY: Joi.string().allow('').optional(),
  AWS_REGION: Joi.string().allow('').optional(),
  AWS_S3_BUCKET: Joi.string().allow('').optional(),
  AWS_ACCESS_KEY_ID: Joi.string().allow('').optional(),
  AWS_SECRET_ACCESS_KEY: Joi.string().allow('').optional(),
  PAYMENTS_PROVIDER: Joi.string()
    .valid('local', 'razorpay', 'phonepe', 'cashfree')
    .default('local'),
})
  // Guard: never allow the insecure dev JWT defaults to survive into production.
  .custom((value, helpers) => {
    if (value.NODE_ENV === 'production') {
      const secrets = [
        value.JWT_ACCESS_SECRET,
        value.JWT_REFRESH_SECRET,
        value.JWT_APP_ACCESS_SECRET,
        value.JWT_APP_REFRESH_SECRET,
      ];
      if (secrets.some((s) => typeof s === 'string' && s.startsWith('dev-'))) {
        return helpers.error('any.invalid', {
          message: 'Insecure dev JWT secret used in production',
        });
      }
    }
    return value;
  }, 'production secret guard')
  .prefs({ convert: true, abortEarly: false });

export type EnvVars = {
  NODE_ENV: 'development' | 'test' | 'production';
  PORT: number;
  API_PREFIX: string;
  LOG_LEVEL: string;
  CORS_ORIGINS: string;
  RATE_LIMIT_TTL_SECONDS: number;
  RATE_LIMIT_MAX: number;
  BODY_LIMIT: string;
  IDEMPOTENCY_TTL_HOURS: number;
  DB_HOST: string;
  DB_PORT: number;
  DB_USERNAME: string;
  DB_PASSWORD: string;
  DB_NAME: string;
  DB_SSL: boolean;
  DB_LOGGING: boolean;
  REDIS_HOST: string;
  REDIS_PORT: number;
  DISPATCH_RADIUS_KM: number;
  DISPATCH_ACCEPTANCE_WINDOW_SECONDS: number;
  DISPATCH_MAX_ATTEMPTS: number;
  REDIS_PASSWORD?: string;
  JWT_ACCESS_SECRET: string;
  JWT_REFRESH_SECRET: string;
  JWT_ACCESS_TTL: string;
  JWT_REFRESH_TTL: string;
  PAYMENTS_PROVIDER: 'local' | 'razorpay' | 'phonepe' | 'cashfree';
  [key: string]: unknown;
};
