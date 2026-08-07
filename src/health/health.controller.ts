import { Controller, Get } from '@nestjs/common';
import { HealthCheck, HealthCheckService, TypeOrmHealthIndicator } from '@nestjs/terminus';
import { ApiTags } from '@nestjs/swagger';
import { PostgisHealthIndicator } from './postgis.health';
import { RedisHealthIndicator } from './redis.health';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly db: TypeOrmHealthIndicator,
    private readonly postgis: PostgisHealthIndicator,
    private readonly redis: RedisHealthIndicator,
  ) {}

  /** Liveness — is the process up and serving? Cheap, no external deps. */
  @Get('live')
  @HealthCheck()
  live() {
    return this.health.check([]);
  }

  /** Readiness — can we actually serve traffic (DB + PostGIS + Redis all good)? */
  @Get()
  @HealthCheck()
  readiness() {
    return this.health.check([
      () => this.db.pingCheck('database'),
      () => this.postgis.isHealthy('postgis'),
      () => this.redis.isHealthy('redis'),
    ]);
  }
}
