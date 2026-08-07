import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../common/database/base.entity';
import { BookingStatus } from '../booking.enums';

/**
 * Append-only audit trail of every booking state change (§4.3, build-brief M6). Never
 * updated or deleted — the source of truth for "what happened to this booking, when, and who
 * did it". Complements the global audit_logs with booking-scoped, queryable history.
 */
@Entity({ name: 'booking_status_history' })
export class BookingStatusHistoryEntity extends BaseEntity {
  @Index('ix_booking_status_history_booking')
  @Column({ name: 'booking_id', type: 'uuid' })
  bookingId!: string;

  @Column({ name: 'from_status', type: 'varchar', length: 16, nullable: true })
  fromStatus!: BookingStatus | null;

  @Column({ name: 'to_status', type: 'varchar', length: 16 })
  toStatus!: BookingStatus;

  @Column({ name: 'actor_type', type: 'varchar', length: 16 })
  actorType!: string;

  @Column({ name: 'actor_id', type: 'uuid', nullable: true })
  actorId!: string | null;

  @Column({ type: 'text', nullable: true })
  reason!: string | null;

  @Column({ type: 'jsonb', default: () => "'{}'" })
  metadata!: Record<string, unknown>;
}
