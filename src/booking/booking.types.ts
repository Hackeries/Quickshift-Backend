/** A pickup or drop endpoint snapshot stored on quotes and bookings. */
export interface BookingLocation {
  lat: number;
  lng: number;
  address: string;
  state: string;
  city: string;
  pincode: string;
  contactName: string;
  contactPhone: string;
}

/** Extra fare inputs beyond the core trip (mirror of the M4 engine inputs). */
export interface FareExtras {
  labourCount?: number;
  waitingMinutes?: number;
  additionalStops?: number;
  isNight?: boolean;
  passThrough?: { toll?: number; parking?: number; permit?: number };
  couponCode?: string;
}
