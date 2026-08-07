import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../common/database/base.entity';
import { BookingLocation } from '../../booking/booking.types';
import { QuotationStatus } from '../quotation.enums';

/**
 * A manual quotation request for a quotation-mode category (e.g. Machine Shifting). Ops prices
 * it; the customer accepts to convert it into a booking with a frozen breakdown. Priced amount
 * is in paise. This is the Porter "on-demand quote for large moves" model.
 */
@Entity({ name: 'quotation_requests' })
export class QuotationRequestEntity extends BaseEntity {
  @Index('ix_quotation_customer', ['customerId'])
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

  @Column({ name: 'distance_km', type: 'numeric', precision: 8, scale: 2, default: 0 })
  distanceKm!: string;

  @Column({ name: 'declared_weight_kg', type: 'numeric', precision: 10, scale: 2, default: 0 })
  declaredWeightKg!: string;

  @Column({ name: 'declared_goods_value', type: 'numeric', precision: 14, scale: 2, default: 0 })
  declaredGoodsValue!: string;

  @Column({ type: 'text', nullable: true })
  description!: string | null;

  @Column({ name: 'photo_keys', type: 'text', array: true, default: '{}' })
  photoKeys!: string[];

  @Column({ type: 'varchar', length: 16, default: QuotationStatus.REQUESTED })
  status!: QuotationStatus;

  @Column({ name: 'quoted_amount_paise', type: 'bigint', nullable: true })
  quotedAmountPaise!: string | null;

  @Column({ name: 'quote_notes', type: 'text', nullable: true })
  quoteNotes!: string | null;

  @Column({ name: 'quoted_by', type: 'uuid', nullable: true })
  quotedBy!: string | null;

  @Column({ name: 'quoted_at', type: 'timestamptz', nullable: true })
  quotedAt!: Date | null;

  @Column({ name: 'expires_at', type: 'timestamptz', nullable: true })
  expiresAt!: Date | null;

  @Column({ name: 'booking_id', type: 'uuid', nullable: true })
  bookingId!: string | null;
}
