import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../common/database/base.entity';

/** A post-trip rating (1–5) from one party about the other. One per (booking, rater side). */
@Entity({ name: 'ratings' })
@Index('uq_ratings_booking_rater', ['bookingId', 'raterType'], { unique: true })
export class RatingEntity extends BaseEntity {
  @Column({ name: 'booking_id', type: 'uuid' })
  bookingId!: string;

  @Column({ name: 'rater_type', type: 'varchar', length: 16 })
  raterType!: string; // 'customer' | 'driver'

  @Column({ name: 'rater_id', type: 'uuid' })
  raterId!: string;

  @Index('ix_ratings_ratee')
  @Column({ name: 'ratee_id', type: 'uuid' })
  rateeId!: string;

  @Column({ type: 'int' })
  stars!: number;

  @Column({ type: 'text', nullable: true })
  comment!: string | null;
}
