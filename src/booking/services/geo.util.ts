/** Pure geo helpers for server-side distance. No I/O — unit-testable in isolation. */

export interface LatLng {
  lat: number;
  lng: number;
}

const R_KM = 6371; // mean earth radius
const toRad = (deg: number): number => (deg * Math.PI) / 180;

/**
 * Great-circle (straight-line) distance between two coordinates, in km, via the haversine
 * formula. This is the floor of any real road distance and is computed from the ACTUAL
 * pickup/drop points — so it cannot be understated by a client.
 */
export function haversineKm(a: LatLng, b: LatLng): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h = Math.sin(dLat / 2) ** 2 + Math.sin(dLng / 2) ** 2 * Math.cos(lat1) * Math.cos(lat2);
  return 2 * R_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Road distance estimate = straight-line × a road factor (typical urban factor ≈ 1.3). */
export function estimatedRoadKm(a: LatLng, b: LatLng, roadFactor: number): number {
  return Math.round(haversineKm(a, b) * roadFactor * 100) / 100;
}

/** Stable cache key for a coordinate pair (rounded to ~100m so near-identical trips share it). */
export function distanceCacheKey(a: LatLng, b: LatLng): string {
  const r = (n: number) => n.toFixed(3); // 3 dp ≈ 110m
  return `dist:${r(a.lat)},${r(a.lng)}:${r(b.lat)},${r(b.lng)}`;
}
