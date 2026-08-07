import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../common/database/base.entity';
import { OtpPurpose } from '../booking.enums';

/**
 * A pickup or drop verification code for a booking (§4.3). The delivery OTP is a shared
 * secret between the customer and the driver — not a stored credential — so it is held
 * server-side, readable ONLY by the owning customer, and the DRIVER's verification attempts
 * are rate-limited (attempts vs max_attempts). Exactly the Porter/Uber POD model.
 *
 * One active row per (booking, purpose); regeneration replaces the code and resets attempts.
 */
@Entity({ name: 'booking_otps' })
@Index('uq_booking_otps_booking_purpose', ['bookingId', 'purpose'], { unique: true })
export class BookingOtpEntity extends BaseEntity {
  @Column({ name: 'booking_id', type: 'uuid' })
  bookingId!: string;

  @Column({ type: 'varchar', length: 8 })
  purpose!: OtpPurpose;

  @Column({ type: 'varchar', length: 8 })
  code!: string;

  @Column({ type: 'int', default: 0 })
  attempts!: number;

  @Column({ name: 'max_attempts', type: 'int', default: 5 })
  maxAttempts!: number;

  @Column({ name: 'verified_at', type: 'timestamptz', nullable: true })
  verifiedAt!: Date | null;
}
