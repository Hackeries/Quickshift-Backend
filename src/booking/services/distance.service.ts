import { Injectable } from '@nestjs/common';
import { BookingLocation } from '../booking.types';

/**
 * Distance seam. Production wires the Google Directions API (Master Spec §8) for real
 * road distance; the dev/test stub uses the client-supplied distance so the fare is
 * computable offline. Single integration point, same pattern as geocoding.
 */
@Injectable()
export class DistanceService {
  /**
   * Resolve trip distance in km. Stub: returns the client-supplied value. Google impl
   * (later) would compute it from pickup/drop and ignore the client hint.
   */
  async resolveKm(
    _pickup: BookingLocation,
    _drop: BookingLocation,
    clientProvidedKm: number,
  ): Promise<number> {
    return clientProvidedKm;
  }
}
