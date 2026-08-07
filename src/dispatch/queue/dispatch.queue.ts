/** BullMQ queue + job names for dispatch. */
export const DISPATCH_QUEUE = 'dispatch';

export const DispatchJob = {
  /** Fired when an offer's acceptance window elapses; re-offers to the next driver. */
  OFFER_TIMEOUT: 'offer-timeout',
} as const;

export interface OfferTimeoutJobData {
  offerId: string;
  bookingId: string;
}
