/**
 * Booking lifecycle. M5 only creates bookings in CREATED; the full state machine
 * (assignment → dispatch → in-transit → delivered → settled, with transitions and audit)
 * arrives in M6. The enum lists the eventual states so the column type is stable now.
 */
export enum BookingStatus {
  CREATED = 'created',
  ASSIGNED = 'assigned',
  DISPATCHED = 'dispatched',
  IN_TRANSIT = 'in_transit',
  DELIVERED = 'delivered',
  CANCELLED = 'cancelled',
  SETTLED = 'settled',
}

/** Lifecycle of a persisted fare quote. */
export enum QuoteStatus {
  ACTIVE = 'active',
  CONSUMED = 'consumed',
  EXPIRED = 'expired',
}

/** Reasons a chosen vehicle can be rejected for a material (booking-time hard block). */
export enum IncompatibilityReason {
  OVERWEIGHT = 'OVERWEIGHT',
  REQUIRES_CRANE = 'REQUIRES_CRANE',
  REQUIRES_ENCLOSED = 'REQUIRES_ENCLOSED',
  REQUIRES_FLATBED_OR_LONG = 'REQUIRES_FLATBED_OR_LONG',
  NOT_IN_ALLOWLIST = 'NOT_IN_ALLOWLIST',
}

/** Which trip checkpoint an OTP verifies. */
export enum OtpPurpose {
  PICKUP = 'pickup',
  DROP = 'drop',
}
