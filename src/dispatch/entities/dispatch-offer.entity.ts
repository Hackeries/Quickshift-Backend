import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../common/database/base.entity';
import { DispatchOfferStatus } from '../dispatch.enums';

/**
 * A single offer of a booking to one driver, with an acceptance window (expires_at). Offers
 * are made sequentially to the nearest compatible drivers; the acceptance timeout is a
 * BullMQ delayed job, never an in-request sleep (audit H4).
 */
@Entity({ name: 'dispatch_offers' })
@Index('ix_dispatch_offers_booking', ['bookingId'])
@Index('ix_dispatch_offers_driver_status', ['driverId', 'status'])
export class DispatchOfferEntity extends BaseEntity {
  @Column({ name: 'booking_id', type: 'uuid' })
  bookingId!: string;

  @Column({ name: 'driver_id', type: 'uuid' })
  driverId!: string;

  /** 1-based position in the dispatch attempt sequence for this booking. */
  @Column({ name: 'attempt', type: 'int' })
  attempt!: number;

  @Column({ type: 'varchar', length: 16, default: DispatchOfferStatus.OFFERED })
  status!: DispatchOfferStatus;

  @Column({ name: 'distance_meters', type: 'numeric', precision: 10, scale: 2, nullable: true })
  distanceMeters!: string | null;

  @Column({ name: 'offered_at', type: 'timestamptz', default: () => 'now()' })
  offeredAt!: Date;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt!: Date;

  @Column({ name: 'responded_at', type: 'timestamptz', nullable: true })
  respondedAt!: Date | null;
}
