import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../common/database/base.entity';
import { BookingStatus } from '../booking.enums';
import { BookingLocation } from '../booking.types';
import type { FareBreakdown } from '../../pricing/services/fare-engine.service';

/**
 * A confirmed booking (§4.3). Stores the FROZEN fare snapshot + pricing_version_id, so later
 * pricing edits never rewrite this booking's fare. pickup/drop state are promoted to columns
 * because M10's interstate e-way + permit logic queries them; the declared goods value is
 * captured here at the source (audit H2 — e-way tests against goods value, not fare).
 */
@Entity({ name: 'bookings' })
export class BookingEntity extends BaseEntity {
  @Index('uq_bookings_code', { unique: true })
  @Column({ name: 'booking_code', type: 'varchar', length: 24 })
  bookingCode!: string;

  @Index('ix_bookings_customer')
  @Column({ name: 'customer_id', type: 'uuid' })
  customerId!: string;

  @Column({ name: 'category_code', type: 'varchar', length: 64 })
  categoryCode!: string;

  @Column({ name: 'material_id', type: 'uuid' })
  materialId!: string;

  @Column({ name: 'vehicle_type_code', type: 'varchar', length: 64 })
  vehicleTypeCode!: string;

  @Column({ type: 'jsonb' })
  pickup!: BookingLocation;

  @Column({ type: 'jsonb' })
  drop!: BookingLocation;

  // Promoted for compliance queries (interstate detection in M10).
  @Column({ name: 'pickup_state', type: 'varchar', length: 128 })
  pickupState!: string;

  @Column({ name: 'drop_state', type: 'varchar', length: 128 })
  dropState!: string;

  @Column({ name: 'distance_km', type: 'numeric', precision: 8, scale: 2 })
  distanceKm!: string;

  @Column({ name: 'declared_weight_kg', type: 'numeric', precision: 12, scale: 2 })
  declaredWeightKg!: string;

  @Column({ name: 'declared_goods_value', type: 'numeric', precision: 14, scale: 2, default: 0 })
  declaredGoodsValue!: string;

  @Column({ name: 'material_photo_keys', type: 'text', array: true, default: '{}' })
  materialPhotoKeys!: string[];

  @Column({ name: 'scheduled_at', type: 'timestamptz', nullable: true })
  scheduledAt!: Date | null;

  @Column({ type: 'jsonb', default: () => "'{}'" })
  extras!: Record<string, unknown>;

  // --- frozen fare snapshot ---
  @Column({ name: 'pricing_version_id', type: 'uuid', nullable: true })
  pricingVersionId!: string | null;

  @Column({ name: 'fare_breakdown', type: 'jsonb' })
  fareBreakdown!: FareBreakdown;

  @Column({ name: 'customer_payable', type: 'numeric', precision: 14, scale: 2 })
  customerPayable!: string;

  @Column({ name: 'quote_id', type: 'uuid', nullable: true })
  quoteId!: string | null;

  /** The driver who accepted dispatch (set on assignment). */
  @Index('ix_bookings_assigned_driver')
  @Column({ name: 'assigned_driver_id', type: 'uuid', nullable: true })
  assignedDriverId!: string | null;

  /** Mining/transit permit for regulated materials (sand, minor minerals) — §7.4. */
  @Column({ name: 'mining_permit_number', type: 'varchar', length: 128, nullable: true })
  miningPermitNumber!: string | null;

  @Column({ name: 'mining_permit_doc_key', type: 'varchar', length: 512, nullable: true })
  miningPermitDocKey!: string | null;

  /** Denormalised payment state, driven by payment events (production payments layer). */
  @Column({ name: 'payment_status', type: 'varchar', length: 16, default: 'unpaid' })
  paymentStatus!: string;

  @Index('ix_bookings_status')
  @Column({ type: 'varchar', length: 16, default: BookingStatus.CREATED })
  status!: BookingStatus;
}
