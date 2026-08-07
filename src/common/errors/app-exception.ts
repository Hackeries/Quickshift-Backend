import { HttpException, HttpStatus } from '@nestjs/common';
import { ErrorCode, ErrorCodeHttpStatus, ErrorCodeValue } from './error-codes';

export interface AppExceptionOptions {
  /** Human-readable message (safe to surface to clients). */
  message?: string;
  /** Structured, machine-consumable detail (e.g. suggested vehicle, offending field). */
  details?: unknown;
  /** Override the default HTTP status for this code. */
  httpStatus?: HttpStatus;
}

/**
 * The one exception domain code should throw. Carries a stable machine-readable `code`
 * plus optional structured `details`. The global filter renders it into the standard
 * error envelope. Extending HttpException keeps it compatible with Nest's pipeline.
 */
export class AppException extends HttpException {
  public readonly code: ErrorCodeValue;
  public readonly details?: unknown;

  constructor(code: ErrorCodeValue, options: AppExceptionOptions = {}) {
    const status = options.httpStatus ?? ErrorCodeHttpStatus[code] ?? HttpStatus.BAD_REQUEST;
    super({ code, message: options.message ?? code, details: options.details }, status);
    this.code = code;
    this.details = options.details;
  }

  static notFound(message = 'Resource not found', details?: unknown) {
    return new AppException(ErrorCode.NOT_FOUND, { message, details });
  }

  static validation(message = 'Validation failed', details?: unknown) {
    return new AppException(ErrorCode.VALIDATION_FAILED, { message, details });
  }

  static conflict(message = 'Conflict', details?: unknown) {
    return new AppException(ErrorCode.CONFLICT, { message, details });
  }

  static unauthorized(message = 'Unauthorized', details?: unknown) {
    return new AppException(ErrorCode.UNAUTHORIZED, { message, details });
  }

  static forbidden(message = 'Forbidden', details?: unknown) {
    return new AppException(ErrorCode.FORBIDDEN, { message, details });
  }
}
