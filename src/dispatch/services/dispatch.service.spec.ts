/* eslint-disable @typescript-eslint/no-explicit-any -- mock collaborators are intentionally loosely typed */
import { DispatchService } from './dispatch.service';
import { DispatchOfferStatus } from '../dispatch.enums';
import { BookingStatus } from '../../booking/booking.enums';

/**
 * Unit tests for the dispatch decision logic with mocked collaborators. The PostGIS
 * nearest-driver query and the BullMQ worker are exercised by the e2e/integration suite on a
 * live stack; here we pin the branch behaviour that must never regress.
 */
function makeService(overrides: {
  booking?: any;
  priorOffers?: any[];
  nearest?: any[];
  offer?: any;
}) {
  const offersRepo = {
    find: jest.fn().mockResolvedValue(overrides.priorOffers ?? []),
    findOne: jest.fn().mockResolvedValue(overrides.offer ?? null),
    save: jest.fn().mockImplementation(async (o) => ({ id: 'offer-1', ...o })),
    create: jest.fn().mockImplementation((o) => o),
    update: jest.fn().mockResolvedValue(undefined),
  };
  const bookingsRepo = {
    findOne: jest.fn().mockResolvedValue(overrides.booking ?? null),
  };
  const queue = { add: jest.fn().mockResolvedValue(undefined) };
  const drivers = {
    findNearestAvailable: jest.fn().mockResolvedValue(overrides.nearest ?? []),
    setAvailability: jest.fn().mockResolvedValue(undefined),
    getByUserId: jest.fn(),
  };
  const transitions = { transition: jest.fn().mockResolvedValue(undefined) };
  const gateway = { emitDriverOffer: jest.fn(), emitBookingStatus: jest.fn() };
  const config = {
    getOrThrow: () => ({ radiusKm: 15, acceptanceWindowSeconds: 30, maxAttempts: 3 }),
  };
  const dataSource = {} as any;

  const svc = new DispatchService(
    offersRepo as any,
    bookingsRepo as any,
    queue as any,
    dataSource,
    drivers as any,
    transitions as any,
    gateway as any,
    config as any,
  );
  return { svc, offersRepo, queue, drivers, gateway, transitions };
}

const booking = (over: any = {}) => ({
  id: 'b1',
  status: BookingStatus.CREATED,
  customerId: 'cust-1',
  vehicleTypeCode: 'pickup',
  pickup: { lat: 28.6, lng: 77.2 },
  drop: { lat: 28.7, lng: 77.3 },
  ...over,
});

describe('DispatchService.offerNext', () => {
  it('creates an offer, pushes to the driver, and enqueues a delayed timeout (H4)', async () => {
    const { svc, offersRepo, queue, gateway } = makeService({
      booking: booking(),
      priorOffers: [],
      nearest: [{ driverId: 'd1', userId: 'u1', distanceMeters: 500 }],
    });
    await svc.offerNext('b1');
    expect(offersRepo.save).toHaveBeenCalled();
    expect(gateway.emitDriverOffer).toHaveBeenCalledWith(
      'u1',
      expect.objectContaining({ event: 'dispatch.offer' }),
    );
    // The acceptance window is a DELAYED job, not a sleep.
    expect(queue.add).toHaveBeenCalledWith(
      'offer-timeout',
      expect.objectContaining({ offerId: expect.any(String), bookingId: 'b1' }),
      expect.objectContaining({ delay: 30000 }),
    );
  });

  it('stops offering once the booking is no longer CREATED', async () => {
    const { svc, offersRepo, queue } = makeService({
      booking: booking({ status: BookingStatus.ASSIGNED }),
    });
    await svc.offerNext('b1');
    expect(offersRepo.save).not.toHaveBeenCalled();
    expect(queue.add).not.toHaveBeenCalled();
  });

  it('emits dispatch.exhausted after maxAttempts', async () => {
    const priors = [{ driverId: 'a' }, { driverId: 'b' }, { driverId: 'c' }]; // == maxAttempts (3)
    const { svc, queue, gateway } = makeService({ booking: booking(), priorOffers: priors });
    await svc.offerNext('b1');
    expect(queue.add).not.toHaveBeenCalled();
    expect(gateway.emitBookingStatus).toHaveBeenCalledWith(
      'cust-1',
      'b1',
      expect.objectContaining({ event: 'dispatch.exhausted' }),
    );
  });

  it('emits dispatch.no_driver when nobody is nearby', async () => {
    const { svc, queue, gateway } = makeService({
      booking: booking(),
      priorOffers: [],
      nearest: [],
    });
    await svc.offerNext('b1');
    expect(queue.add).not.toHaveBeenCalled();
    expect(gateway.emitBookingStatus).toHaveBeenCalledWith(
      'cust-1',
      'b1',
      expect.objectContaining({ event: 'dispatch.no_driver' }),
    );
  });
});

describe('DispatchService.handleOfferTimeout', () => {
  it('is a no-op if the offer is no longer pending (accepted meanwhile)', async () => {
    const { svc, offersRepo } = makeService({
      offer: { id: 'offer-1', status: DispatchOfferStatus.ACCEPTED, bookingId: 'b1' },
    });
    const spy = jest.spyOn(svc, 'offerNext').mockResolvedValue();
    await svc.handleOfferTimeout({ offerId: 'offer-1', bookingId: 'b1' });
    expect(offersRepo.save).not.toHaveBeenCalled();
    expect(spy).not.toHaveBeenCalled();
  });

  it('expires a still-pending offer and re-offers to the next driver', async () => {
    const { svc, offersRepo } = makeService({
      offer: { id: 'offer-1', status: DispatchOfferStatus.OFFERED, bookingId: 'b1' },
    });
    const spy = jest.spyOn(svc, 'offerNext').mockResolvedValue();
    await svc.handleOfferTimeout({ offerId: 'offer-1', bookingId: 'b1' });
    expect(offersRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ status: DispatchOfferStatus.EXPIRED }),
    );
    expect(spy).toHaveBeenCalledWith('b1');
  });
});
