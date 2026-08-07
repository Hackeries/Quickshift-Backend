import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomInt } from 'crypto';
import { Repository } from 'typeorm';
import { AppException } from '../../common/errors/app-exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { CompanySettingsService } from '../../catalog/services/company-settings.service';
import { BookingOtpEntity } from '../entities/booking-otp.entity';
import { OtpPurpose } from '../booking.enums';

@Injectable()
export class BookingOtpService {
  constructor(
    @InjectRepository(BookingOtpEntity) private readonly otps: Repository<BookingOtpEntity>,
    private readonly companySettings: CompanySettingsService,
  ) {}

  private generateCode(): string {
    // 4-digit numeric, cryptographically random (matches Porter/Uber POD codes).
    return String(randomInt(0, 10000)).padStart(4, '0');
  }

  private async upsert(
    bookingId: string,
    purpose: OtpPurpose,
    maxAttempts: number,
  ): Promise<BookingOtpEntity> {
    let row = await this.otps.findOne({ where: { bookingId, purpose } });
    const code = this.generateCode();
    if (row) {
      row.code = code;
      row.attempts = 0;
      row.maxAttempts = maxAttempts;
      row.verifiedAt = null;
    } else {
      row = this.otps.create({
        bookingId,
        purpose,
        code,
        attempts: 0,
        maxAttempts,
        verifiedAt: null,
      });
    }
    return this.otps.save(row);
  }

  /** Generate the pickup (if required) and drop OTPs for a booking — called on assignment. */
  async generateForBooking(bookingId: string): Promise<void> {
    const settings = await this.companySettings.get();
    const maxAttempts = settings.otpMaxAttempts;
    if (settings.pickupOtpRequired) {
      await this.upsert(bookingId, OtpPurpose.PICKUP, maxAttempts);
    }
    await this.upsert(bookingId, OtpPurpose.DROP, maxAttempts); // drop is always required
  }

  /** The customer's own codes for a booking (ownership is enforced by the caller). */
  async codesForBooking(
    bookingId: string,
  ): Promise<Array<{ purpose: OtpPurpose; code: string; verified: boolean }>> {
    const rows = await this.otps.find({ where: { bookingId } });
    return rows.map((r) => ({ purpose: r.purpose, code: r.code, verified: r.verifiedAt != null }));
  }

  /** Whether a pickup OTP is currently required (config-driven). */
  async isPickupRequired(): Promise<boolean> {
    return (await this.companySettings.get()).pickupOtpRequired;
  }

  /**
   * Verify a submitted code for a checkpoint. Rate-limited: after max_attempts wrong tries the
   * code locks (admin/customer must regenerate). Constant work regardless of match.
   */
  async verify(bookingId: string, purpose: OtpPurpose, submitted: string): Promise<void> {
    const invalidCode =
      purpose === OtpPurpose.PICKUP ? ErrorCode.PICKUP_OTP_INVALID : ErrorCode.DROP_OTP_INVALID;
    const row = await this.otps.findOne({ where: { bookingId, purpose } });
    if (!row)
      throw new AppException(ErrorCode.OTP_NOT_FOUND, {
        message: 'No verification code for this booking.',
      });

    if (row.attempts >= row.maxAttempts) {
      throw new AppException(ErrorCode.OTP_ATTEMPTS_EXCEEDED, {
        message: 'Too many incorrect attempts. Ask the customer to regenerate the code.',
      });
    }

    if ((submitted ?? '').trim() !== row.code) {
      row.attempts += 1;
      await this.otps.save(row);
      throw new AppException(invalidCode, {
        message: 'Incorrect verification code.',
        details: { attemptsLeft: Math.max(0, row.maxAttempts - row.attempts) },
      });
    }

    row.verifiedAt = new Date();
    await this.otps.save(row);
  }

  /** Regenerate a code (customer or admin) — resets attempts. */
  async regenerate(
    bookingId: string,
    purpose: OtpPurpose,
  ): Promise<{ purpose: OtpPurpose; code: string }> {
    const settings = await this.companySettings.get();
    const row = await this.upsert(bookingId, purpose, settings.otpMaxAttempts);
    return { purpose, code: row.code };
  }
}
