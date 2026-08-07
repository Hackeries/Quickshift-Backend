import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type Redis from 'ioredis';
import { REDIS_CLIENT } from '../../redis/redis.module';
import { BookingLocation } from '../booking.types';
import { distanceCacheKey, estimatedRoadKm, haversineKm } from './geo.util';

interface MapsConfig {
  apiKey: string;
  roadFactor: number;
  cacheTtlSeconds: number;
  minClientFraction: number;
}

export interface ResolvedDistance {
  km: number;
  source: 'google' | 'estimate';
  cached: boolean;
}

/**
 * Resolves trip distance SERVER-SIDE. The client-declared distance is only a hint — the
 * authoritative figure is either the Google Distance Matrix result (when a key is configured)
 * or a road-factored great-circle estimate computed from the actual pickup/drop coordinates.
 * Either way the customer cannot understate distance to underpay (pricing integrity). Results
 * are cached in Redis keyed by rounded coordinates to control API cost and latency.
 */
@Injectable()
export class DistanceService {
  private readonly logger = new Logger(DistanceService.name);
  private readonly cfg: MapsConfig;

  constructor(
    config: ConfigService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {
    this.cfg = config.getOrThrow<MapsConfig>('maps');
  }

  /**
   * Authoritative distance in km. `clientProvidedKm` is accepted only as a sanity hint; the
   * returned value is always server-computed. Signature preserved for existing callers.
   */
  async resolveKm(
    pickup: BookingLocation,
    drop: BookingLocation,
    clientProvidedKm: number,
  ): Promise<number> {
    const resolved = await this.resolve(pickup, drop);
    if (clientProvidedKm > 0 && clientProvidedKm < resolved.km * this.cfg.minClientFraction) {
      this.logger.warn(
        `Client-declared distance ${clientProvidedKm}km is well below computed ${resolved.km}km — using computed.`,
      );
    }
    return resolved.km;
  }

  /** Full resolution with provenance (used by callers that want source/cache info). */
  async resolve(pickup: BookingLocation, drop: BookingLocation): Promise<ResolvedDistance> {
    const key = distanceCacheKey(pickup, drop);
    const cached = await this.readCache(key);
    if (cached) return { ...cached, cached: true };

    let result: Omit<ResolvedDistance, 'cached'>;
    if (this.cfg.apiKey) {
      result = (await this.fromGoogle(pickup, drop)) ?? {
        km: this.estimate(pickup, drop),
        source: 'estimate',
      };
    } else {
      result = { km: this.estimate(pickup, drop), source: 'estimate' };
    }

    await this.writeCache(key, result);
    return { ...result, cached: false };
  }

  private estimate(pickup: BookingLocation, drop: BookingLocation): number {
    const straight = haversineKm(pickup, drop);
    return Math.max(straight, estimatedRoadKm(pickup, drop, this.cfg.roadFactor));
  }

  /**
   * Google Distance Matrix seam. Returns null on any failure so the caller falls back to the
   * estimate — a maps outage must never block a booking.
   */
  private async fromGoogle(
    pickup: BookingLocation,
    drop: BookingLocation,
  ): Promise<Omit<ResolvedDistance, 'cached'> | null> {
    try {
      const url =
        `https://maps.googleapis.com/maps/api/distancematrix/json` +
        `?origins=${pickup.lat},${pickup.lng}&destinations=${drop.lat},${drop.lng}` +
        `&mode=driving&key=${this.cfg.apiKey}`;
      const res = await fetch(url);
      const data = (await res.json()) as {
        rows?: Array<{ elements?: Array<{ status?: string; distance?: { value?: number } }> }>;
      };
      const meters = data?.rows?.[0]?.elements?.[0]?.distance?.value;
      const status = data?.rows?.[0]?.elements?.[0]?.status;
      if (status !== 'OK' || typeof meters !== 'number') return null;
      return { km: Math.round((meters / 1000) * 100) / 100, source: 'google' };
    } catch (err) {
      this.logger.warn(
        `Google Distance Matrix failed, falling back to estimate: ${(err as Error).message}`,
      );
      return null;
    }
  }

  private async readCache(key: string): Promise<Omit<ResolvedDistance, 'cached'> | null> {
    try {
      const raw = await this.redis.get(key);
      return raw ? (JSON.parse(raw) as Omit<ResolvedDistance, 'cached'>) : null;
    } catch {
      return null;
    }
  }

  private async writeCache(key: string, value: Omit<ResolvedDistance, 'cached'>): Promise<void> {
    try {
      await this.redis.set(key, JSON.stringify(value), 'EX', this.cfg.cacheTtlSeconds);
    } catch {
      // best-effort; a cache write failure must not break quoting
    }
  }
}
