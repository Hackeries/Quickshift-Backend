import { RatingService } from './rating.service';
import { BookingStatus } from '../../booking/booking.enums';
import { AppException } from '../../common/errors/app-exception';

/* eslint-disable @typescript-eslint/no-explicit-any -- in-memory stubs */

function makeService(opts: { booking?: any; existingRating?: any; ratingsByRatee?: any[] }) {
  const ratingRows: any[] = [...(opts.ratingsByRatee ?? [])];
  const ratings = {
    findOne: jest.fn().mockResolvedValue(opts.existingRating ?? null),
    find: jest.fn().mockImplementation(async () => ratingRows),
    create: jest.fn().mockImplementation((r) => r),
    save: jest.fn().mockImplementation(async (r) => {
      const saved = { id: 'r1', ...r };
      ratingRows.push(saved);
      return saved;
    }),
  };
  const bookings = { findOne: jest.fn().mockResolvedValue(opts.booking ?? null) };
  const profile: any = { id: 'driver-1', ratingAvg: '0', ratingCount: 0 };
  const manager = {
    getRepository: jest.fn().mockImplementation((entity: any) => {
      if (entity?.name === 'RatingEntity' || entity === undefined) return ratings;
      // DriverProfileEntity repo
      return {
        findOne: jest.fn().mockResolvedValue(profile),
        find: jest
          .fn()
          .mockImplementation(async () => ratingRows.filter((r) => r.raterType === 'customer')),
        save: jest.fn().mockImplementation(async (p) => Object.assign(profile, p)),
      };
    }),
  };
  const dataSource = {
    transaction: jest.fn().mockImplementation(async (cb: any) => cb(manager)),
  } as any;
  const drivers = { getByUserId: jest.fn().mockResolvedValue({ id: 'driver-1' }) } as any;
  const svc = new RatingService(ratings as any, bookings as any, dataSource, drivers);
  return { svc, profile, ratingRows };
}

const deliveredBooking = (over: any = {}) => ({
  id: 'b1',
  customerId: 'cust-1',
  assignedDriverId: 'driver-1',
  status: BookingStatus.DELIVERED,
  ...over,
});

describe('RatingService', () => {
  it('rejects rating a trip that is not completed', async () => {
    const { svc } = makeService({
      booking: deliveredBooking({ status: BookingStatus.IN_TRANSIT }),
    });
    await expect(svc.customerRateDriver('cust-1', 'b1', 5)).rejects.toBeInstanceOf(AppException);
  });

  it('rejects a duplicate rating from the same side', async () => {
    const { svc } = makeService({ booking: deliveredBooking(), existingRating: { id: 'x' } });
    try {
      await svc.customerRateDriver('cust-1', 'b1', 4);
      fail('should throw');
    } catch (e) {
      expect((e as AppException).code).toBe('RATING_ALREADY_EXISTS');
    }
  });

  it('records a rating and recomputes the driver aggregate exactly', async () => {
    const { svc, profile } = makeService({
      booking: deliveredBooking(),
      ratingsByRatee: [{ rateeId: 'driver-1', raterType: 'customer', stars: 4 }],
    });
    await svc.customerRateDriver('cust-1', 'b1', 5); // now [4,5] → avg 4.50, count 2
    expect(profile.ratingCount).toBe(2);
    expect(profile.ratingAvg).toBe('4.50');
  });

  it('rejects a booking that is not the customer’s', async () => {
    const { svc } = makeService({ booking: deliveredBooking({ customerId: 'someone-else' }) });
    await expect(svc.customerRateDriver('cust-1', 'b1', 5)).rejects.toBeInstanceOf(AppException);
  });
});
