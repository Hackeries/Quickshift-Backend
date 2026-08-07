/** Driver availability for dispatch. */
export enum DriverAvailability {
  OFFLINE = 'offline',
  AVAILABLE = 'available',
  ON_TRIP = 'on_trip',
}

/** Lifecycle of a single dispatch offer to one driver. */
export enum DispatchOfferStatus {
  OFFERED = 'offered',
  ACCEPTED = 'accepted',
  REJECTED = 'rejected',
  EXPIRED = 'expired',
  /** Superseded because another driver accepted the booking first. */
  CANCELLED = 'cancelled',
}
