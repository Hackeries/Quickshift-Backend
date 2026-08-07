import { Injectable, NestMiddleware } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import { requestContext } from '../context/request-context';

const REQUEST_ID_HEADER = 'x-request-id';

/**
 * Establishes the per-request id and AsyncLocalStorage context for the whole request.
 *
 * - Reuses an inbound `X-Request-Id` (so a request can be traced across services) or
 *   generates a UUID.
 * - Echoes it back on the response header.
 * - Runs the rest of the request inside the ALS store, so the logger, exception filter,
 *   and (later) the audit log all see the same id without passing it around.
 *
 * pino-http is also configured (in main.ts) to use the same id via `genReqId`, so log
 * lines and the error envelope agree.
 */
@Injectable()
export class RequestContextMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction): void {
    const headerVal = req.headers[REQUEST_ID_HEADER];
    const inbound = Array.isArray(headerVal) ? headerVal[0] : headerVal;
    const requestId = inbound && inbound.trim().length > 0 ? inbound : randomUUID();

    // Expose on the request for pino-http genReqId and any downstream reader.
    (req as Request & { id?: string }).id = requestId;
    res.setHeader('X-Request-Id', requestId);

    requestContext.run({ requestId }, () => next());
  }
}
