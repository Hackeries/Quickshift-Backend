import { Injectable } from '@nestjs/common';
import { BookingLocation } from '../booking.types';

/**
 * Reverse-geocoding seam. Production wires Google Maps (Master Spec §8) to derive
 * state/city/pincode from lat/lng; the dev/test stub trusts the client-supplied components
 * so the booking flow stays hermetic (no paid API, no network in tests). The integration
 * point is a single method — swap this impl behind the same interface later, exactly like
 * the Firebase identity provider.
 */
@Injectable()
export class GeocodingService {
  /**
   * Ensure a location has state/city/pincode. Stub: passes through client-supplied values.
   * Google impl (later) would overwrite these from a reverse-geocode of lat/lng.
   */
  async enrich(location: BookingLocation): Promise<BookingLocation> {
    return location;
  }
}
