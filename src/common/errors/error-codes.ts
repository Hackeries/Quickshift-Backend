import { HttpStatus } from '@nestjs/common';

/**
 * Central registry of stable, machine-readable error codes.
 *
 * The three client apps switch on `error.code`, so these strings are part of the API
 * contract (frozen in Milestone 13) and must never be renamed once shipped. Each
 * milestone adds its own domain codes here rather than scattering literals across the
 * codebase — this file is the single source of truth the OpenAPI docs and apps reference.
 *
 * Milestone 1 seeds only the generic platform codes. Domain codes named in the build
 * brief (RATES_NOT_CONFIGURED, VEHICLE_OVERWEIGHT, DISPATCH_EXPIRED, DROP_OTP_INVALID,
 * GEOFENCE_TOO_FAR, KYC_SUSPENDED, WALLET_BELOW_MINIMUM, LOADING_PHOTOS_REQUIRED, …)
 * are added by the milestones that own them.
 */
export const ErrorCode = {
  // --- Generic / platform (Milestone 1) ---
  VALIDATION_FAILED: 'VALIDATION_FAILED',
  NOT_FOUND: 'NOT_FOUND',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  CONFLICT: 'CONFLICT',
  RATE_LIMITED: 'RATE_LIMITED',
  PAYLOAD_TOO_LARGE: 'PAYLOAD_TOO_LARGE',
  UNSUPPORTED_MEDIA_TYPE: 'UNSUPPORTED_MEDIA_TYPE',
  INTERNAL: 'INTERNAL',
  SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE',

  // --- Idempotency (Milestone 1 infrastructure) ---
  IDEMPOTENCY_KEY_MISSING: 'IDEMPOTENCY_KEY_MISSING',
  IDEMPOTENCY_KEY_INVALID: 'IDEMPOTENCY_KEY_INVALID',
  IDEMPOTENCY_CONFLICT: 'IDEMPOTENCY_CONFLICT',
  IDEMPOTENCY_IN_PROGRESS: 'IDEMPOTENCY_IN_PROGRESS',

  // --- Auth & RBAC (Milestone 2) ---
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  TOKEN_EXPIRED: 'TOKEN_EXPIRED',
  TOKEN_INVALID: 'TOKEN_INVALID',
  TOKEN_AUDIENCE_MISMATCH: 'TOKEN_AUDIENCE_MISMATCH',
  REFRESH_INVALID: 'REFRESH_INVALID',
  REFRESH_REUSED: 'REFRESH_REUSED',
  USER_SUSPENDED: 'USER_SUSPENDED',
  ADMIN_LOCKED_OUT: 'ADMIN_LOCKED_OUT',
  ROLE_CONFLICT: 'ROLE_CONFLICT',
  EMAIL_TAKEN: 'EMAIL_TAKEN',
  IDENTITY_TOKEN_INVALID: 'IDENTITY_TOKEN_INVALID',

  // --- Catalog & config (Milestone 3) ---
  CATALOG_CODE_TAKEN: 'CATALOG_CODE_TAKEN',
  CATALOG_IN_USE: 'CATALOG_IN_USE',
  CATEGORY_NOT_FOUND: 'CATEGORY_NOT_FOUND',
  MATERIAL_NOT_FOUND: 'MATERIAL_NOT_FOUND',
  VEHICLE_TYPE_NOT_FOUND: 'VEHICLE_TYPE_NOT_FOUND',
  KYC_DOCUMENT_TYPE_NOT_FOUND: 'KYC_DOCUMENT_TYPE_NOT_FOUND',
  SERVICE_CITY_NOT_FOUND: 'SERVICE_CITY_NOT_FOUND',

  // --- Pricing & fare engine (Milestone 4) ---
  RATES_NOT_CONFIGURED: 'RATES_NOT_CONFIGURED',
  COMMISSION_NOT_CONFIGURED: 'COMMISSION_NOT_CONFIGURED',
  PRICING_VERSION_NOT_FOUND: 'PRICING_VERSION_NOT_FOUND',
  PRICING_VERSION_IMMUTABLE: 'PRICING_VERSION_IMMUTABLE',
  COUPON_NOT_FOUND: 'COUPON_NOT_FOUND',
  COUPON_EXPIRED: 'COUPON_EXPIRED',
  COUPON_INACTIVE: 'COUPON_INACTIVE',
} as const;

export type ErrorCodeValue = (typeof ErrorCode)[keyof typeof ErrorCode];

/**
 * Default HTTP status for each code. A code may be raised with an explicit status
 * override, but this table gives every code a sensible default so callers usually
 * only need to name the code.
 */
export const ErrorCodeHttpStatus: Record<ErrorCodeValue, HttpStatus> = {
  [ErrorCode.VALIDATION_FAILED]: HttpStatus.BAD_REQUEST,
  [ErrorCode.NOT_FOUND]: HttpStatus.NOT_FOUND,
  [ErrorCode.UNAUTHORIZED]: HttpStatus.UNAUTHORIZED,
  [ErrorCode.FORBIDDEN]: HttpStatus.FORBIDDEN,
  [ErrorCode.CONFLICT]: HttpStatus.CONFLICT,
  [ErrorCode.RATE_LIMITED]: HttpStatus.TOO_MANY_REQUESTS,
  [ErrorCode.PAYLOAD_TOO_LARGE]: HttpStatus.PAYLOAD_TOO_LARGE,
  [ErrorCode.UNSUPPORTED_MEDIA_TYPE]: HttpStatus.UNSUPPORTED_MEDIA_TYPE,
  [ErrorCode.INTERNAL]: HttpStatus.INTERNAL_SERVER_ERROR,
  [ErrorCode.SERVICE_UNAVAILABLE]: HttpStatus.SERVICE_UNAVAILABLE,
  [ErrorCode.IDEMPOTENCY_KEY_MISSING]: HttpStatus.BAD_REQUEST,
  [ErrorCode.IDEMPOTENCY_KEY_INVALID]: HttpStatus.BAD_REQUEST,
  [ErrorCode.IDEMPOTENCY_CONFLICT]: HttpStatus.CONFLICT,
  [ErrorCode.IDEMPOTENCY_IN_PROGRESS]: HttpStatus.CONFLICT,
  [ErrorCode.INVALID_CREDENTIALS]: HttpStatus.UNAUTHORIZED,
  [ErrorCode.TOKEN_EXPIRED]: HttpStatus.UNAUTHORIZED,
  [ErrorCode.TOKEN_INVALID]: HttpStatus.UNAUTHORIZED,
  [ErrorCode.TOKEN_AUDIENCE_MISMATCH]: HttpStatus.UNAUTHORIZED,
  [ErrorCode.REFRESH_INVALID]: HttpStatus.UNAUTHORIZED,
  [ErrorCode.REFRESH_REUSED]: HttpStatus.UNAUTHORIZED,
  [ErrorCode.USER_SUSPENDED]: HttpStatus.FORBIDDEN,
  [ErrorCode.ADMIN_LOCKED_OUT]: HttpStatus.TOO_MANY_REQUESTS,
  [ErrorCode.ROLE_CONFLICT]: HttpStatus.CONFLICT,
  [ErrorCode.EMAIL_TAKEN]: HttpStatus.CONFLICT,
  [ErrorCode.IDENTITY_TOKEN_INVALID]: HttpStatus.UNAUTHORIZED,
  [ErrorCode.CATALOG_CODE_TAKEN]: HttpStatus.CONFLICT,
  [ErrorCode.CATALOG_IN_USE]: HttpStatus.CONFLICT,
  [ErrorCode.CATEGORY_NOT_FOUND]: HttpStatus.NOT_FOUND,
  [ErrorCode.MATERIAL_NOT_FOUND]: HttpStatus.NOT_FOUND,
  [ErrorCode.VEHICLE_TYPE_NOT_FOUND]: HttpStatus.NOT_FOUND,
  [ErrorCode.KYC_DOCUMENT_TYPE_NOT_FOUND]: HttpStatus.NOT_FOUND,
  [ErrorCode.SERVICE_CITY_NOT_FOUND]: HttpStatus.NOT_FOUND,
  [ErrorCode.RATES_NOT_CONFIGURED]: HttpStatus.CONFLICT,
  [ErrorCode.COMMISSION_NOT_CONFIGURED]: HttpStatus.CONFLICT,
  [ErrorCode.PRICING_VERSION_NOT_FOUND]: HttpStatus.NOT_FOUND,
  [ErrorCode.PRICING_VERSION_IMMUTABLE]: HttpStatus.CONFLICT,
  [ErrorCode.COUPON_NOT_FOUND]: HttpStatus.NOT_FOUND,
  [ErrorCode.COUPON_EXPIRED]: HttpStatus.UNPROCESSABLE_ENTITY,
  [ErrorCode.COUPON_INACTIVE]: HttpStatus.UNPROCESSABLE_ENTITY,
};
