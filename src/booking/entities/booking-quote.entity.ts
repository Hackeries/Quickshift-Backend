import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../common/database/base.entity';
import { QuoteStatus } from '../booking.enums';
import { BookingLocation } from '../booking.types';
import type { FareBreakdown } from '../../pricing/services/fare-engine.service';

/**
 * A persisted, short-lived fare quote (§4.3). Created by POST /bookings/quote after the
 * compatibility + weight checks pass and the M4 engine prices the trip. Confirming a
 * booking consumes the quote. Persisting (rather than a stateless token) gives an audit
 * trail, server-authoritative expiry, and quote→booking conversion analytics.
 *
 * The FULL breakdown (including commission) is stored for settlement; customer-facing
 * responses strip commission.
 */
@Entity({ name: 'booking_quotes' })
export class BookingQuoteEntity extends BaseEntity {
  @Index('ix_booking_quotes_customer')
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

  @Column({ name: 'distance_km', type: 'numeric', precision: 8, scale: 2 })
  distanceKm!: string;

  @Column({ name: 'declared_weight_kg', type: 'numeric', precision: 12, scale: 2 })
  declaredWeightKg!: string;

  @Column({ name: 'declared_goods_value', type: 'numeric', precision: 14, scale: 2, default: 0 })
  declaredGoodsValue!: string;

  /** Mirror of the fare-extra inputs, so confirm re-prices identically. */
  @Column({ type: 'jsonb', default: () => "'{}'" })
  extras!: Record<string, unknown>;

  @Column({ name: 'pricing_version_id', type: 'uuid' })
  pricingVersionId!: string;

  @Column({ name: 'fare_breakdown', type: 'jsonb' })
  fareBreakdown!: FareBreakdown;

  @Column({ name: 'customer_payable', type: 'numeric', precision: 14, scale: 2 })
  customerPayable!: string;

  @Column({ type: 'varchar', length: 16, default: QuoteStatus.ACTIVE })
  status!: QuoteStatus;

  @Index('ix_booking_quotes_expires')
  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt!: Date;
}
