import { BookingStatus } from '../booking.enums';

/** Domain event names emitted on the EventEmitter2 bus. */
export const BookingEventName = {
  CREATED: 'booking.created',
  STATUS_CHANGED: 'booking.status_changed',
  ASSIGNED: 'booking.assigned',
  CANCELLED: 'booking.cancelled',
  CANCELLATION_FEE: 'booking.cancellation_fee',
} as const;

export interface BookingCreatedEvent {
  bookingId: string;
  customerId: string;
  vehicleTypeCode: string;
  categoryCode: string;
  /** Immediate dispatch vs scheduled (dispatch is deferred until scheduledAt). */
  scheduledAt: Date | null;
  pickup: { lat: number; lng: number };
}

export interface BookingStatusChangedEvent {
  bookingId: string;
  from: BookingStatus | null;
  to: BookingStatus;
  actorType: string;
  actorId: string | null;
}

export interface BookingCancellationFeeEvent {
  bookingId: string;
  driverId: string;
  feeRupees: number;
}
