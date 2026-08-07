/** Pure analytics derivations, isolated so they can be unit-tested without a database. */

export function rate(part: number, whole: number): number {
  if (whole <= 0) return 0;
  return Math.round((part / whole) * 10000) / 100; // percentage, 2 dp
}

export interface FunnelInput {
  total: number;
  byStatus: Record<string, number>;
}

/**
 * Derive operational rates from a booking status funnel. Cancellation and fulfilment are the
 * two headline ops numbers on any logistics dashboard.
 */
export function operationalRates(input: FunnelInput): {
  cancellationRate: number;
  fulfilmentRate: number;
} {
  const cancelled = input.byStatus['cancelled'] ?? 0;
  const delivered = (input.byStatus['delivered'] ?? 0) + (input.byStatus['settled'] ?? 0);
  return {
    cancellationRate: rate(cancelled, input.total),
    fulfilmentRate: rate(delivered, input.total),
  };
}
