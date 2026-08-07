import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../common/database/base.entity';
import { MaterialUnit } from '../catalog.enums';

/**
 * A material within a category (§2, §4.2). Carries the handling flags the compatibility
 * matrix reads, plus requires_mining_permit for sand (§7.4, consumed in M10).
 */
@Entity({ name: 'materials' })
export class MaterialEntity extends BaseEntity {
  @Index('uq_materials_code', { unique: true })
  @Column({ type: 'varchar', length: 64 })
  code!: string;

  @Column({ type: 'varchar', length: 128 })
  name!: string;

  @Index('ix_materials_category')
  @Column({ name: 'category_id', type: 'uuid' })
  categoryId!: string;

  @Column({ type: 'varchar', length: 16 })
  unit!: MaterialUnit;

  @Column({ name: 'typical_weight_kg', type: 'numeric', precision: 12, scale: 2, nullable: true })
  typicalWeightKg!: string | null;

  @Column({ name: 'typical_volume_cft', type: 'numeric', precision: 12, scale: 2, nullable: true })
  typicalVolumeCft!: string | null;

  /** Explicit allowlist of vehicle-type codes; empty = no allowlist restriction. */
  @Column({ name: 'allowed_vehicle_type_codes', type: 'text', array: true, default: '{}' })
  allowedVehicleTypeCodes!: string[];

  // --- handling flags (§4.2) ---
  @Column({ name: 'needs_weatherproofing', type: 'boolean', default: false })
  needsWeatherproofing!: boolean;

  @Column({ name: 'needs_crane_load', type: 'boolean', default: false })
  needsCraneLoad!: boolean;

  @Column({ type: 'boolean', default: false })
  oversized!: boolean;

  @Column({ type: 'boolean', default: false })
  fragile!: boolean;

  @Column({ name: 'is_non_trading', type: 'boolean', default: false })
  isNonTrading!: boolean;

  /** Sand and similar — requires a state mining-transit permit in addition to e-way (§7.4). */
  @Column({ name: 'requires_mining_permit', type: 'boolean', default: false })
  requiresMiningPermit!: boolean;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive!: boolean;
}
