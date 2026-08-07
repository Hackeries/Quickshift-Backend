import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { AuthConfig } from '../../config/configuration';
import { REDIS_CLIENT } from '../../redis/redis.module';

/**
 * Brute-force lockout for admin login, keyed on (email + ip) in Redis.
 *
 * After `maxAttempts` failures within `windowSeconds`, the pair is locked for
 * `durationSeconds`. Redis TTLs do the expiry; no cleanup job needed.
 */
@Injectable()
export class LockoutService {
  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    private readonly config: ConfigService,
  ) {}

  private cfg() {
    return this.config.getOrThrow<AuthConfig>('auth').lockout;
  }

  private failKey(email: string, ip: string) {
    return `admin:login:fail:${email.toLowerCase()}:${ip}`;
  }

  private lockKey(email: string, ip: string) {
    return `admin:login:lock:${email.toLowerCase()}:${ip}`;
  }

  async ensureNotLocked(email: string, ip: string): Promise<void> {
    const locked = await this.redis.get(this.lockKey(email, ip));
    if (locked) {
      const ttl = await this.redis.ttl(this.lockKey(email, ip));
      const err = new Error('locked') as Error & { retryAfterSeconds?: number };
      err.retryAfterSeconds = ttl > 0 ? ttl : this.cfg().durationSeconds;
      throw err;
    }
  }

  /** Record a failed attempt; lock the pair if the threshold is crossed. */
  async recordFailure(email: string, ip: string): Promise<void> {
    const { maxAttempts, windowSeconds, durationSeconds } = this.cfg();
    const key = this.failKey(email, ip);
    const attempts = await this.redis.incr(key);
    if (attempts === 1) {
      await this.redis.expire(key, windowSeconds);
    }
    if (attempts >= maxAttempts) {
      await this.redis.set(this.lockKey(email, ip), '1', 'EX', durationSeconds);
      await this.redis.del(key);
    }
  }

  async reset(email: string, ip: string): Promise<void> {
    await this.redis.del(this.failKey(email, ip), this.lockKey(email, ip));
  }
}
