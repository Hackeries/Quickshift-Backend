import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Enables the database extensions the platform depends on:
 *   - uuid-ossp  → uuid_generate_v4() for UUID primary keys (BaseEntity).
 *   - postgis    → geospatial types + the nearest-driver query in Milestone 7.
 *
 * Running this as a versioned migration (rather than a docker init script) guarantees
 * any fresh database — local, CI, or prod — gets the extensions deterministically.
 */
export class EnableExtensions1700000000000 implements MigrationInterface {
  name = 'EnableExtensions1700000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp";`);
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "postgis";`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Extensions are shared infrastructure; dropping PostGIS could break other objects.
    // Intentionally left as a no-op so a revert of app migrations never removes them.
    void queryRunner;
  }
}
