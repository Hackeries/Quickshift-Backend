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
};
