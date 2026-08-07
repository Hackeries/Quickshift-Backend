import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Seeds spec-derived catalog reference data. Idempotent per code (ON CONFLICT DO NOTHING).
 *
 *   - Categories: the five §2 categories (Machine Shifting = quotation).
 *   - Vehicle types: the §4.2 fleet, capacities at the spec's indicative (conservative)
 *     tonnages — admin-editable. INDICATIVE per the spec footnote; confirm exact tonnage
 *     per model before launch. Flags set per the §4.2 table.
 *   - KYC docs: the §5 statutory set; Insurance/PUC/FC/Permit are suspend_on_expiry
 *     (audit H3 — this is what makes FC + permit actually auto-suspend in M13).
 *   - Materials: a minimal spec-derived starter set so the compatibility matrix is
 *     demonstrable. Weights/volumes are left NULL where the spec gives no figure — no
 *     numbers are invented. No pricing is seeded anywhere (that is M4, and starts at 0).
 */
export class SeedCatalog1700000000005 implements MigrationInterface {
  name = 'SeedCatalog1700000000005';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // --- Categories ---
    const categories: Array<[string, string, string, boolean, number]> = [
      // code, name, pricing_mode, requires_permit_check, sort_order
      ['home_shifting', 'Home Shifting', 'instant', false, 1],
      ['construction_material', 'Construction Material', 'instant', true, 2],
      ['centering_shuttering', 'Centering / Shuttering', 'instant', false, 3],
      ['machine_shifting', 'Machine Shifting', 'quotation', false, 4],
      ['non_trading', 'Non-Trading Material', 'instant', false, 5],
    ];
    for (const [code, name, mode, permit, sort] of categories) {
      await queryRunner.query(
        `INSERT INTO service_categories (code, name, pricing_mode, requires_permit_check, sort_order)
         VALUES ($1, $2, $3, $4, $5) ON CONFLICT (code) DO NOTHING`,
        [code, name, mode, permit, sort],
      );
    }

    // --- Vehicle types (§4.2). Columns: code,name,capacity_kg,body_type,has_crane,is_enclosed,is_flatbed,sort ---
    const vehicles: Array<[string, string, number, string, boolean, boolean, boolean, number]> = [
      ['two_wheeler', 'Two Wheeler', 20, 'box', false, true, false, 1],
      ['tata_ace', 'Tata Ace (Mini)', 750, 'closed', false, true, false, 2],
      ['pickup', 'Pickup', 1500, 'open', false, false, true, 3],
      ['mini_truck', 'Mini Truck', 2500, 'closed', false, true, false, 4],
      ['truck_14ft', '14 Ft Truck', 5000, 'closed', false, true, false, 5],
      ['truck_17ft', '17 Ft Truck', 9000, 'closed', false, true, false, 6],
      ['truck_22ft', '22 Ft Truck', 10000, 'container', false, true, false, 7],
      ['trailer', 'Trailer', 15000, 'flatbed', false, false, true, 8],
      ['hydra', 'Hydra', 12000, 'crane_mounted', true, false, true, 9],
      ['crane', 'Crane', 20000, 'crane_mounted', true, false, false, 10],
    ];
    for (const [code, name, cap, body, crane, enclosed, flatbed, sort] of vehicles) {
      await queryRunner.query(
        `INSERT INTO vehicle_types (code, name, capacity_kg, body_type, has_crane, is_enclosed, is_flatbed, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT (code) DO NOTHING`,
        [code, name, cap, body, crane, enclosed, flatbed, sort],
      );
    }
    // Trailer is long enough for oversized loads even without the flatbed flag alone.
    await queryRunner.query(
      `UPDATE vehicle_types SET max_length_ft = 22 WHERE code = 'trailer' AND max_length_ft IS NULL`,
    );

    // --- KYC document types (§5). *_expiry marked suspend_on_expiry per audit H3 ---
    const docs: Array<[string, string, string, boolean, boolean, boolean, number]> = [
      // code, name, applies_to, is_mandatory, requires_expiry, suspend_on_expiry, sort
      ['driving_licence', 'Driving Licence', 'driver', true, true, false, 1],
      ['vehicle_rc', 'Vehicle Registration Certificate', 'vehicle', true, false, false, 2],
      ['insurance', 'Vehicle Insurance', 'vehicle', true, true, true, 3],
      ['puc', 'PUC Certificate', 'vehicle', true, true, true, 4],
      ['fitness_certificate', 'Fitness Certificate', 'vehicle', true, true, true, 5],
      ['goods_carriage_permit', 'Goods Carriage Permit', 'vehicle', true, true, true, 6],
      ['pan_card', 'PAN', 'driver', true, false, false, 7],
      ['business_pan', 'Business PAN', 'fleet', false, false, false, 8],
      ['gst_registration', 'GST Registration', 'fleet', false, false, false, 9],
      ['odc_permit', 'ODC Permit', 'vehicle', false, true, false, 10],
    ];
    for (const [code, name, applies, mand, exp, suspend, sort] of docs) {
      await queryRunner.query(
        `INSERT INTO kyc_document_types (code, name, applies_to, is_mandatory, requires_expiry, suspend_on_expiry, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (code) DO NOTHING`,
        [code, name, applies, mand, exp, suspend, sort],
      );
    }

    // --- Starter materials (spec-derived flags; weights/volumes left NULL — not invented) ---
    const catId = async (code: string): Promise<string> => {
      const r: Array<{ id: string }> = await queryRunner.query(
        `SELECT id FROM service_categories WHERE code = $1`,
        [code],
      );
      return r[0].id;
    };
    const construction = await catId('construction_material');
    const centering = await catId('centering_shuttering');
    const machine = await catId('machine_shifting');
    const home = await catId('home_shifting');
    const nonTrading = await catId('non_trading');

    // code, name, category_id, unit, weatherproof, crane, oversized, fragile, non_trading, mining_permit
    const materials: Array<
      [string, string, string, string, boolean, boolean, boolean, boolean, boolean, boolean]
    > = [
      ['cement', 'Cement', construction, 'bag', true, false, false, false, false, false],
      ['sand', 'Sand', construction, 'tonne', false, false, false, false, false, true],
      ['steel', 'Steel', construction, 'tonne', false, false, false, false, false, false],
      ['bricks', 'Bricks', construction, 'piece', false, false, false, false, false, false],
      [
        'centering_plates',
        'Centering Plates',
        centering,
        'piece',
        false,
        false,
        true,
        false,
        false,
        false,
      ],
      ['scaffolding', 'Scaffolding', centering, 'bundle', false, false, true, false, false, false],
      [
        'industrial_machine',
        'Industrial Machine',
        machine,
        'piece',
        false,
        true,
        true,
        false,
        false,
        false,
      ],
      ['household_goods', 'Household Goods', home, 'trip', false, false, false, true, false, false],
      [
        'office_assets',
        'Office Assets (Internal Transfer)',
        nonTrading,
        'trip',
        false,
        false,
        false,
        false,
        true,
        false,
      ],
    ];
    for (const [code, name, cat, unit, wp, crane, over, frag, nt, mining] of materials) {
      await queryRunner.query(
        `INSERT INTO materials (code, name, category_id, unit, needs_weatherproofing, needs_crane_load, oversized, fragile, is_non_trading, requires_mining_permit)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) ON CONFLICT (code) DO NOTHING`,
        [code, name, cat, unit, wp, crane, over, frag, nt, mining],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM materials`);
    await queryRunner.query(`DELETE FROM kyc_document_types`);
    await queryRunner.query(`DELETE FROM vehicle_types`);
    await queryRunner.query(`DELETE FROM service_categories`);
  }
}
