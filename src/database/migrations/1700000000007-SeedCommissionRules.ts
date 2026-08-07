import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Seeds the §4.5 commission percentages — the one set of pricing numbers the spec states
 * explicitly (Home 10%, Construction 8%, Machine 12%, Centering 10%). Non-Trading defaults
 * to 0 (spec gives no figure) and an admin sets it. These are stored as configurable rules,
 * not hardcoded. No fare numbers (base/per-km/minimum) are seeded — those default to 0 and a
 * Super Admin publishes them, so RATES_NOT_CONFIGURED guards quoting until then.
 */
export class SeedCommissionRules1700000000007 implements MigrationInterface {
  name = 'SeedCommissionRules1700000000007';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const rules: Array<[string, number]> = [
      ['home_shifting', 10],
      ['construction_material', 8],
      ['machine_shifting', 12],
      ['centering_shuttering', 10],
      ['non_trading', 0],
    ];
    for (const [code, pct] of rules) {
      await queryRunner.query(
        `INSERT INTO commission_rules (category_code, commission_pct, is_active)
         VALUES ($1, $2, true) ON CONFLICT (category_code) DO NOTHING`,
        [code, pct],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM commission_rules`);
  }
}
