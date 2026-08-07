export enum PaymentOrderStatus {
  CREATED = 'created', // gateway order created, awaiting customer payment
  CAPTURED = 'captured', // funds captured
  FAILED = 'failed',
  REFUNDED = 'refunded', // fully refunded
  PARTIALLY_REFUNDED = 'partially_refunded',
}

/** Booking-level payment state (denormalised for querying/gating). */
export enum BookingPaymentStatus {
  UNPAID = 'unpaid',
  PAID = 'paid',
  REFUNDED = 'refunded',
}

export enum RefundStatus {
  PENDING = 'pending',
  PROCESSED = 'processed',
  FAILED = 'failed',
}
