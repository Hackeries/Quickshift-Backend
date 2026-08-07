import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../common/database/base.entity';
import { VehicleBodyType } from '../catalog.enums';

/**
 * A vehicle profile (§4.2). Stores the ENFORCED capacity number plus the
 * compatibility-relevant attributes the previous build omitted (audit H1):
 * has_crane / is_enclosed / is_flatbed and max dimensions. All of these are settable via
 * the admin API (create AND update) — that omission is exactly what made crane /
 * weatherproofed / oversized materials un-bookable last time.
 */
@Entity({ name: 'vehicle_types' })
export class VehicleTypeEntity extends BaseEntity {
  @Index('uq_vehicle_types_code', { unique: true })
  @Column({ type: 'varchar', length: 64 })
  code!: string;

  @Column({ type: 'varchar', length: 128 })
  name!: string;

  /** Rated payload in kg — the number the overweight hard-block (§4.2, M5) enforces. */
  @Column({ name: 'capacity_kg', type: 'int' })
  capacityKg!: number;

  @Column({ name: 'body_type', type: 'varchar', length: 16 })
  bodyType!: VehicleBodyType;

  // --- H1: compatibility attributes ---
  @Column({ name: 'has_crane', type: 'boolean', default: false })
  hasCrane!: boolean;

  @Column({ name: 'is_enclosed', type: 'boolean', default: false })
  isEnclosed!: boolean;

  @Column({ name: 'is_flatbed', type: 'boolean', default: false })
  isFlatbed!: boolean;

  @Column({ name: 'max_length_ft', type: 'numeric', precision: 6, scale: 2, nullable: true })
  maxLengthFt!: string | null;

  @Column({ name: 'max_width_ft', type: 'numeric', precision: 6, scale: 2, nullable: true })
  maxWidthFt!: string | null;

  @Column({ name: 'max_height_ft', type: 'numeric', precision: 6, scale: 2, nullable: true })
  maxHeightFt!: string | null;

  @Column({ type: 'text', nullable: true })
  description!: string | null;

  @Column({ name: 'sort_order', type: 'int', default: 0 })
  sortOrder!: number;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive!: boolean;
}
