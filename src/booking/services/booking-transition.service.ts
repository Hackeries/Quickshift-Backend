import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AppException } from '../../common/errors/app-exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { AuditService } from '../../audit/audit.service';
import { BookingEntity } from '../entities/booking.entity';
import { BookingStatusHistoryEntity } from '../entities/booking-status-history.entity';
import { BookingStatus } from '../booking.enums';
import { BookingStateMachine } from '../state/booking-state-machine';
import { BookingEventName, BookingStatusChangedEvent } from '../events/booking-events';

export interface TransitionActor {
  type: 'customer' | 'driver' | 'admin' | 'system';
  id: string | null;
}

export interface TransitionOptions {
  reason?: string;
  metadata?: Record<string, unknown>;
  /** Optional guard: require the booking to currently be in one of these statuses. */
  expectedFrom?: BookingStatus[];
  /** Extra column updates applied atomically within the transition transaction. */
  patch?: Partial<BookingEntity>;
}

@Injectable()
export class BookingTransitionService {
  constructor(
    @InjectRepository(BookingEntity) private readonly bookings: Repository<BookingEntity>,
    private readonly dataSource: DataSource,
    private readonly stateMachine: BookingStateMachine,
    private readonly audit: AuditService,
    private readonly events: EventEmitter2,
  ) {}

  /**
   * Move a booking to a new status: validates the transition, updates the row, appends
   * history, and emits domain events — all in one transaction. Row-locked so two concurrent
   * transitions (e.g. two drivers accepting) can't both win.
   */
  async transition(
    bookingId: string,
    to: BookingStatus,
    actor: TransitionActor,
    options: TransitionOptions = {},
  ): Promise<BookingEntity> {
    const changed = await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(BookingEntity);
      const booking = await repo.findOne({
        where: { id: bookingId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!booking)
        throw new AppException(ErrorCode.BOOKING_NOT_FOUND, { message: 'Booking not found.' });

      if (options.expectedFrom && !options.expectedFrom.includes(booking.status)) {
        throw new AppException(ErrorCode.BOOKING_INVALID_TRANSITION, {
          message: `Booking is "${booking.status}", expected one of ${options.expectedFrom.join(', ')}.`,
          details: { current: booking.status, expected: options.expectedFrom },
        });
      }

      const from = booking.status;
      this.stateMachine.assertTransition(from, to);
      booking.status = to;
      if (options.patch) Object.assign(booking, options.patch);
      await repo.save(booking);

      await manager.getRepository(BookingStatusHistoryEntity).save(
        manager.getRepository(BookingStatusHistoryEntity).create({
          bookingId,
          fromStatus: from,
          toStatus: to,
          actorType: actor.type,
          actorId: actor.id,
          reason: options.reason ?? null,
          metadata: options.metadata ?? {},
        }),
      );

      return { booking, from };
    });

    // Audit admin-initiated transitions in the global log too.
    if (actor.type === 'admin') {
      await this.audit.log({
        action: `booking.transition.${to}`,
        entityType: 'booking',
        entityId: bookingId,
        before: { status: changed.from },
        after: { status: to },
      });
    }

    const payload: BookingStatusChangedEvent = {
      bookingId,
      from: changed.from,
      to,
      actorType: actor.type,
      actorId: actor.id,
    };
    this.events.emit(BookingEventName.STATUS_CHANGED, payload);
    if (to === BookingStatus.ASSIGNED) this.events.emit(BookingEventName.ASSIGNED, payload);
    if (to === BookingStatus.CANCELLED) this.events.emit(BookingEventName.CANCELLED, payload);

    return changed.booking;
  }

  /** Record the initial CREATED state in history (called right after booking creation). */
  async recordCreation(bookingId: string, customerId: string): Promise<void> {
    await this.dataSource.getRepository(BookingStatusHistoryEntity).save(
      this.dataSource.getRepository(BookingStatusHistoryEntity).create({
        bookingId,
        fromStatus: null,
        toStatus: BookingStatus.CREATED,
        actorType: 'customer',
        actorId: customerId,
        metadata: {},
      }),
    );
  }

  history(bookingId: string): Promise<BookingStatusHistoryEntity[]> {
    return this.dataSource.getRepository(BookingStatusHistoryEntity).find({
      where: { bookingId },
      order: { createdAt: 'ASC' },
    });
  }
}
