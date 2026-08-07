import { BookingOtpService } from './booking-otp.service';
import { OtpPurpose } from '../booking.enums';
import { AppException } from '../../common/errors/app-exception';

/* eslint-disable @typescript-eslint/no-explicit-any -- in-memory repo stub */

function makeService(initial?: any) {
  let row = initial ?? null;
  const otps = {
    findOne: jest.fn().mockImplementation(async () => row),
    save: jest.fn().mockImplementation(async (r) => {
      row = { ...row, ...r };
      return row;
    }),
    create: jest.fn().mockImplementation((r) => r),
    find: jest.fn().mockImplementation(async () => (row ? [row] : [])),
  };
  const companySettings = {
    get: jest.fn().mockResolvedValue({ pickupOtpRequired: true, otpMaxAttempts: 3 }),
  };
  const svc = new BookingOtpService(otps as any, companySettings as any);
  return { svc, otps, getRow: () => row, setRow: (r: any) => (row = r) };
}

describe('BookingOtpService.verify', () => {
  it('accepts the correct code and marks it verified', async () => {
    const { svc, getRow } = makeService({
      bookingId: 'b1',
      purpose: OtpPurpose.DROP,
      code: '4242',
      attempts: 0,
      maxAttempts: 3,
      verifiedAt: null,
    });
    await expect(svc.verify('b1', OtpPurpose.DROP, '4242')).resolves.toBeUndefined();
    expect(getRow().verifiedAt).not.toBeNull();
  });

  it('rejects a wrong code and increments attempts', async () => {
    const { svc, getRow } = makeService({
      bookingId: 'b1',
      purpose: OtpPurpose.DROP,
      code: '4242',
      attempts: 0,
      maxAttempts: 3,
      verifiedAt: null,
    });
    await expect(svc.verify('b1', OtpPurpose.DROP, '0000')).rejects.toBeInstanceOf(AppException);
    expect(getRow().attempts).toBe(1);
  });

  it('locks out after max attempts with OTP_ATTEMPTS_EXCEEDED', async () => {
    const { svc } = makeService({
      bookingId: 'b1',
      purpose: OtpPurpose.DROP,
      code: '4242',
      attempts: 3,
      maxAttempts: 3,
      verifiedAt: null,
    });
    try {
      await svc.verify('b1', OtpPurpose.DROP, '4242'); // even correct code is locked out
      fail('should have thrown');
    } catch (e) {
      expect((e as AppException).code).toBe('OTP_ATTEMPTS_EXCEEDED');
    }
  });

  it('throws OTP_NOT_FOUND when no code exists', async () => {
    const { svc } = makeService(null);
    try {
      await svc.verify('b1', OtpPurpose.DROP, '4242');
      fail('should have thrown');
    } catch (e) {
      expect((e as AppException).code).toBe('OTP_NOT_FOUND');
    }
  });

  it('uses the pickup-specific error code for pickup mismatches', async () => {
    const { svc } = makeService({
      bookingId: 'b1',
      purpose: OtpPurpose.PICKUP,
      code: '1111',
      attempts: 0,
      maxAttempts: 3,
      verifiedAt: null,
    });
    try {
      await svc.verify('b1', OtpPurpose.PICKUP, '9999');
      fail('should have thrown');
    } catch (e) {
      expect((e as AppException).code).toBe('PICKUP_OTP_INVALID');
    }
  });
});
