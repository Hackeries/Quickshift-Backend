import { Injectable } from '@nestjs/common';
import { AppException } from '../../common/errors/app-exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { BookingStatus } from '../booking.enums';

/**
 * The booking lifecycle as an explicit, pure state machine. Only legal transitions are
 * permitted; everything else throws BOOKING_INVALID_TRANSITION. Keeping this pure (no DB, no
 * side effects) means the whole transition graph is unit-tested in isolation — the ground
 * M7 dispatch and M8 settlement build on.
 *
 *   created ─▶ assigned ─▶ dispatched ─▶ in_transit ─▶ delivered ─▶ settled
 *      │           │            │
 *      └───────────┴────────────┴──────────────────────▶ cancelled
 *
 * Cancellation is allowed up to (not including) in_transit for CUSTOMERS. Admins may also
 * cancel an in_transit booking (operational exception: accident/breakdown/dispute) — that
 * transition is permitted here but gated to the admin audience in the service layer.
 * delivered and settled are terminal for the forward path; cancelled is terminal.
 */
@Injectable()
export class BookingStateMachine {
  private static readonly TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
    [BookingStatus.CREATED]: [BookingStatus.ASSIGNED, BookingStatus.CANCELLED],
    [BookingStatus.ASSIGNED]: [BookingStatus.DISPATCHED, BookingStatus.CANCELLED],
    [BookingStatus.DISPATCHED]: [BookingStatus.IN_TRANSIT, BookingStatus.CANCELLED],
    [BookingStatus.IN_TRANSIT]: [BookingStatus.DELIVERED, BookingStatus.CANCELLED],
    [BookingStatus.DELIVERED]: [BookingStatus.SETTLED],
    [BookingStatus.SETTLED]: [],
    [BookingStatus.CANCELLED]: [],
  };

  allowedFrom(status: BookingStatus): BookingStatus[] {
    return BookingStateMachine.TRANSITIONS[status] ?? [];
  }

  canTransition(from: BookingStatus, to: BookingStatus): boolean {
    return this.allowedFrom(from).includes(to);
  }

  isTerminal(status: BookingStatus): boolean {
    return this.allowedFrom(status).length === 0;
  }

  assertTransition(from: BookingStatus, to: BookingStatus): void {
    if (!this.canTransition(from, to)) {
      throw new AppException(ErrorCode.BOOKING_INVALID_TRANSITION, {
        message: `Cannot move a booking from "${from}" to "${to}".`,
        details: { from, to, allowed: this.allowedFrom(from) },
      });
    }
  }
}
