import { BookingStateMachine } from './booking-state-machine';
import { BookingStatus } from '../booking.enums';
import { AppException } from '../../common/errors/app-exception';

const sm = new BookingStateMachine();

describe('BookingStateMachine', () => {
  it('permits the forward happy path', () => {
    expect(sm.canTransition(BookingStatus.CREATED, BookingStatus.ASSIGNED)).toBe(true);
    expect(sm.canTransition(BookingStatus.ASSIGNED, BookingStatus.DISPATCHED)).toBe(true);
    expect(sm.canTransition(BookingStatus.DISPATCHED, BookingStatus.IN_TRANSIT)).toBe(true);
    expect(sm.canTransition(BookingStatus.IN_TRANSIT, BookingStatus.DELIVERED)).toBe(true);
    expect(sm.canTransition(BookingStatus.DELIVERED, BookingStatus.SETTLED)).toBe(true);
  });

  it('permits cancellation through in-transit (admin exception at in_transit)', () => {
    expect(sm.canTransition(BookingStatus.CREATED, BookingStatus.CANCELLED)).toBe(true);
    expect(sm.canTransition(BookingStatus.ASSIGNED, BookingStatus.CANCELLED)).toBe(true);
    expect(sm.canTransition(BookingStatus.DISPATCHED, BookingStatus.CANCELLED)).toBe(true);
    expect(sm.canTransition(BookingStatus.IN_TRANSIT, BookingStatus.CANCELLED)).toBe(true); // admin exception
  });

  it('rejects skipping states', () => {
    expect(sm.canTransition(BookingStatus.CREATED, BookingStatus.IN_TRANSIT)).toBe(false);
    expect(sm.canTransition(BookingStatus.CREATED, BookingStatus.DELIVERED)).toBe(false);
    expect(sm.canTransition(BookingStatus.ASSIGNED, BookingStatus.DELIVERED)).toBe(false);
  });

  it('treats settled and cancelled as terminal', () => {
    expect(sm.isTerminal(BookingStatus.SETTLED)).toBe(true);
    expect(sm.isTerminal(BookingStatus.CANCELLED)).toBe(true);
    expect(sm.canTransition(BookingStatus.SETTLED, BookingStatus.IN_TRANSIT)).toBe(false);
    expect(sm.canTransition(BookingStatus.CANCELLED, BookingStatus.ASSIGNED)).toBe(false);
  });

  it('rejects going backwards', () => {
    expect(sm.canTransition(BookingStatus.DELIVERED, BookingStatus.IN_TRANSIT)).toBe(false);
    expect(sm.canTransition(BookingStatus.ASSIGNED, BookingStatus.CREATED)).toBe(false);
  });

  it('assertTransition throws BOOKING_INVALID_TRANSITION on an illegal move', () => {
    expect(() => sm.assertTransition(BookingStatus.CREATED, BookingStatus.DELIVERED)).toThrow(
      AppException,
    );
    try {
      sm.assertTransition(BookingStatus.CREATED, BookingStatus.DELIVERED);
    } catch (e) {
      expect((e as AppException).code).toBe('BOOKING_INVALID_TRANSITION');
    }
  });
});
