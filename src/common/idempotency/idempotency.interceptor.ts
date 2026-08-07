import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { Request, Response } from 'express';
import { Observable, from, of } from 'rxjs';
import { catchError, switchMap, tap } from 'rxjs/operators';
import { IdempotencyConfig } from '../../config/configuration';
import { AppException } from '../errors/app-exception';
import { ErrorCode } from '../errors/error-codes';
import { IDEMPOTENT_KEY } from './idempotent.decorator';
import { IdempotencyService } from './idempotency.service';

const IDEMPOTENCY_HEADER = 'idempotency-key';
// RFC-style key: printable, bounded length. Prevents oversized/garbage keys.
const KEY_PATTERN = /^[A-Za-z0-9_\-:.]{8,255}$/;

/**
 * Enforces idempotency on handlers marked with @Idempotent().
 *
 * Flow:
 *   1. Require and validate the `Idempotency-Key` header.
 *   2. begin(): claim the (key, method, path). If a completed response exists, replay it;
 *      if an identical request is mid-flight, return IDEMPOTENCY_IN_PROGRESS; if the key
 *      was reused with a different body, return IDEMPOTENCY_CONFLICT.
 *   3. On proceed: run the handler, persist the response, and replay it to future retries.
 *      If the handler throws, release the claim so the client can retry.
 */
@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly service: IdempotencyService,
    private readonly config: ConfigService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const isIdempotent = this.reflector.getAllAndOverride<boolean>(IDEMPOTENT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!isIdempotent) {
      return next.handle();
    }

    const req = context.switchToHttp().getRequest<Request>();
    const res = context.switchToHttp().getResponse<Response>();

    const raw = req.headers[IDEMPOTENCY_HEADER];
    const key = Array.isArray(raw) ? raw[0] : raw;

    if (!key) {
      throw new AppException(ErrorCode.IDEMPOTENCY_KEY_MISSING, {
        message: 'This endpoint requires an Idempotency-Key header.',
      });
    }
    if (!KEY_PATTERN.test(key)) {
      throw new AppException(ErrorCode.IDEMPOTENCY_KEY_INVALID, {
        message: 'Idempotency-Key must be 8–255 chars of [A-Za-z0-9_-:.].',
      });
    }

    const method = req.method;
    const path = req.baseUrl + req.path;
    const requestHash = this.service.hashBody(req.body);
    const ttlHours = this.config.getOrThrow<IdempotencyConfig>('idempotency').ttlHours;

    return from(this.service.begin(key, method, path, requestHash, ttlHours)).pipe(
      switchMap((result) => {
        switch (result.outcome) {
          case 'conflict':
            throw new AppException(ErrorCode.IDEMPOTENCY_CONFLICT, {
              message: 'Idempotency-Key was reused with a different request payload.',
            });
          case 'in_progress':
            throw new AppException(ErrorCode.IDEMPOTENCY_IN_PROGRESS, {
              message: 'An identical request is already in progress. Retry shortly.',
            });
          case 'replay':
            res.setHeader('Idempotent-Replayed', 'true');
            res.status(result.status);
            return of(result.body);
          case 'proceed':
          default:
            return next.handle().pipe(
              switchMap((body) =>
                from(this.service.complete(key, method, path, res.statusCode ?? 200, body)).pipe(
                  switchMap(() => of(body)),
                ),
              ),
              catchError((err) =>
                from(this.service.release(key, method, path)).pipe(
                  tap(() => {
                    throw err;
                  }),
                ),
              ),
            );
        }
      }),
    );
  }
}
