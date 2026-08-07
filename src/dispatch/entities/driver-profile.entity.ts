import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../common/database/base.entity';
import { DriverAvailability } from '../dispatch.enums';

/**
 * A driver's operational profile (build-brief M7). Linked 1:1 to a user (role=driver).
 * last_location is a PostGIS geography(Point,4326) used for the nearest-driver query; it is
 * declared here as a raw column and managed via raw SQL in the service (TypeORM has no native
 * geography type). KYC verification gating arrives in M13 — is_verified is present now and
 * dispatch can be configured to require it later.
 */
@Entity({ name: 'driver_profiles' })
export class DriverProfileEntity extends BaseEntity {
  @Index('uq_driver_profiles_user', { unique: true })
  @Column({ name: 'user_id', type: 'uuid' })
  userId!: string;

  @Column({ name: 'display_name', type: 'varchar', length: 128, nullable: true })
  displayName!: string | null;

  /** The vehicle type this driver operates (matches a vehicle_types.code). */
  @Column({ name: 'vehicle_type_code', type: 'varchar', length: 64, nullable: true })
  vehicleTypeCode!: string | null;

  @Column({
    name: 'availability',
    type: 'varchar',
    length: 16,
    default: DriverAvailability.OFFLINE,
  })
  availability!: DriverAvailability;

  @Column({ name: 'is_verified', type: 'boolean', default: false })
  isVerified!: boolean;

  /** Suspended drivers receive no dispatch offers (e.g. an expired mandatory document). */
  @Column({ name: 'is_suspended', type: 'boolean', default: false })
  isSuspended!: boolean;

  @Column({ name: 'suspended_reason', type: 'varchar', length: 256, nullable: true })
  suspendedReason!: string | null;

  /** Denormalised rating aggregate, updated on each new rating. */
  @Column({ name: 'rating_avg', type: 'numeric', precision: 3, scale: 2, default: 0 })
  ratingAvg!: string;

  @Column({ name: 'rating_count', type: 'int', default: 0 })
  ratingCount!: number;

  /** Last known location timestamp; the geography column itself is read/written via SQL. */
  @Column({ name: 'last_location_at', type: 'timestamptz', nullable: true })
  lastLocationAt!: Date | null;
}
