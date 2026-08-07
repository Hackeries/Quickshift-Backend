import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { QueryFailedError } from 'typeorm';
import { getRequestId } from '../context/request-context';
import { AppException } from './app-exception';
import { ErrorCode, ErrorCodeValue } from './error-codes';

interface ErrorEnvelope {
  error: {
    code: ErrorCodeValue | string;
    message: string;
    details?: unknown;
    requestId?: string;
    timestamp: string;
    path: string;
  };
}

/**
 * Global exception filter. Every error leaving the API is normalised into a single
 * envelope shape:
 *
 *   { "error": { code, message, details?, requestId, timestamp, path } }
 *
 * `code` is always a stable machine-readable string the apps switch on. Internal errors
 * never leak stack traces or driver/SQL detail to the client — the full error goes to
 * the structured log, the client gets a generic INTERNAL.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const { status, code, message, details } = this.normalise(exception);

    // 5xx → log at error with the full exception; 4xx → debug (expected client errors).
    const logPayload = {
      code,
      status,
      path: request.originalUrl,
      method: request.method,
      requestId: getRequestId(),
    };
    if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(logPayload, (exception as Error)?.stack);
    } else {
      this.logger.debug(logPayload);
    }

    const envelope: ErrorEnvelope = {
      error: {
        code,
        message,
        ...(details !== undefined ? { details } : {}),
        requestId: getRequestId(),
        timestamp: new Date().toISOString(),
        path: request.originalUrl,
      },
    };

    response.status(status).json(envelope);
  }

  private normalise(exception: unknown): {
    status: number;
    code: ErrorCodeValue | string;
    message: string;
    details?: unknown;
  } {
    // 1. Our own domain exceptions — richest information, pass through verbatim.
    if (exception instanceof AppException) {
      const body = exception.getResponse() as { message?: string; details?: unknown };
      return {
        status: exception.getStatus(),
        code: exception.code,
        message: body?.message ?? exception.code,
        details: body?.details,
      };
    }

    // 2. Rate limiting.
    if (exception instanceof ThrottlerException) {
      return {
        status: HttpStatus.TOO_MANY_REQUESTS,
        code: ErrorCode.RATE_LIMITED,
        message: 'Too many requests, please slow down.',
      };
    }

    // 3. Nest HttpExceptions (incl. ValidationPipe BadRequest).
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const res = exception.getResponse();
      return {
        status,
        code: this.mapHttpStatusToCode(status),
        message: this.extractMessage(res, exception.message),
        details: this.extractValidationDetails(res),
      };
    }

    // 4. TypeORM query failures — never leak SQL/constraint text to clients.
    if (exception instanceof QueryFailedError) {
      return {
        status: HttpStatus.INTERNAL_SERVER_ERROR,
        code: ErrorCode.INTERNAL,
        message: 'An internal error occurred.',
      };
    }

    // 5. Anything else → opaque internal error.
    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      code: ErrorCode.INTERNAL,
      message: 'An internal error occurred.',
    };
  }

  private mapHttpStatusToCode(status: number): ErrorCodeValue | string {
    switch (status) {
      case HttpStatus.BAD_REQUEST:
        return ErrorCode.VALIDATION_FAILED;
      case HttpStatus.UNAUTHORIZED:
        return ErrorCode.UNAUTHORIZED;
      case HttpStatus.FORBIDDEN:
        return ErrorCode.FORBIDDEN;
      case HttpStatus.NOT_FOUND:
        return ErrorCode.NOT_FOUND;
      case HttpStatus.CONFLICT:
        return ErrorCode.CONFLICT;
      case HttpStatus.PAYLOAD_TOO_LARGE:
        return ErrorCode.PAYLOAD_TOO_LARGE;
      case HttpStatus.UNSUPPORTED_MEDIA_TYPE:
        return ErrorCode.UNSUPPORTED_MEDIA_TYPE;
      case HttpStatus.TOO_MANY_REQUESTS:
        return ErrorCode.RATE_LIMITED;
      case HttpStatus.SERVICE_UNAVAILABLE:
        return ErrorCode.SERVICE_UNAVAILABLE;
      default:
        return status >= 500 ? ErrorCode.INTERNAL : `HTTP_${status}`;
    }
  }

  private extractMessage(res: unknown, fallback: string): string {
    if (typeof res === 'string') return res;
    if (res && typeof res === 'object') {
      const m = (res as { message?: unknown }).message;
      if (typeof m === 'string') return m;
      if (Array.isArray(m)) return 'Validation failed';
    }
    return fallback;
  }

  /**
   * ValidationPipe puts field errors in `message` as a string array. Surface them as
   * structured `details` so clients can map errors to fields, while keeping the top-level
   * message generic.
   */
  private extractValidationDetails(res: unknown): unknown {
    if (res && typeof res === 'object') {
      const m = (res as { message?: unknown }).message;
      if (Array.isArray(m)) return { fields: m };
    }
    return undefined;
  }
}
