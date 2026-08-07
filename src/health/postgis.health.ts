import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { HealthCheckError, HealthIndicator, HealthIndicatorResult } from '@nestjs/terminus';
import { DataSource } from 'typeorm';

/**
 * Readiness check that PostGIS is actually installed — not just that Postgres answers.
 * The nearest-driver query (Milestone 7) depends on it, so a DB without PostGIS is not
 * "ready" for this platform even if it pings fine.
 */
@Injectable()
export class PostgisHealthIndicator extends HealthIndicator {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {
    super();
  }

  async isHealthy(key: string): Promise<HealthIndicatorResult> {
    try {
      const rows: Array<{ postgis_version: string }> = await this.dataSource.query(
        'SELECT postgis_version() AS postgis_version',
      );
      const version = rows?.[0]?.postgis_version;
      const result = this.getStatus(key, Boolean(version), { version });
      if (version) return result;
      throw new HealthCheckError('PostGIS not available', result);
    } catch (err) {
      throw new HealthCheckError(
        'PostGIS check failed',
        this.getStatus(key, false, { message: (err as Error).message }),
      );
    }
  }
}
