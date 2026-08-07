import { SetMetadata } from '@nestjs/common';

export const IDEMPOTENT_KEY = 'quickshift:idempotent';

/**
 * Marks a state-changing endpoint as requiring an `Idempotency-Key` header.
 *
 * Opt-in by design: Milestone 1 ships the mechanism and a demo endpoint. The real money
 * and state-transition endpoints (confirm/accept/complete/settle/pay) apply this
 * decorator in their own milestones, per the build brief's API contract requirements.
 */
export const Idempotent = () => SetMetadata(IDEMPOTENT_KEY, true);
