import { AsyncLocalStorage } from 'node:async_hooks';

export interface RequestContextStore {
  requestId: string;
  /** Populated in Milestone 2 once auth exists; kept here so audit logging can read it later. */
  actorId?: string;
  actorType?: string;
}

/**
 * Per-request context propagated with AsyncLocalStorage so any layer (services, the
 * exception filter, later the audit logger) can read the request id without threading
 * the Express request object through every call. Set once per request by
 * RequestContextMiddleware.
 */
export const requestContext = new AsyncLocalStorage<RequestContextStore>();

export function getRequestId(): string | undefined {
  return requestContext.getStore()?.requestId;
}

export function getRequestContext(): RequestContextStore | undefined {
  return requestContext.getStore();
}
