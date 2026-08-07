import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Queue } from 'bullmq';
import { DataSource, In, Repository } from 'typeorm';
import { AppException } from '../../common/errors/app-exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { BookingEntity } from '../../booking/entities/booking.entity';
import { BookingStatus } from '../../booking/booking.enums';
import { BookingTransitionService } from '../../booking/services/booking-transition.service';
import { DispatchConfig } from '../../config/configuration';
import { DriverService } from './driver.service';
import { DispatchOfferEntity } from '../entities/dispatch-offer.entity';
import { DispatchOfferStatus, DriverAvailability } from '../dispatch.enums';
import { DISPATCH_QUEUE, DispatchJob, OfferTimeoutJobData } from '../queue/dispatch.queue';
import { DispatchGateway } from '../gateway/dispatch.gateway';

@Injectable()
export class DispatchService {
  private readonly logger = new Logger(DispatchService.name);
  private readonly cfg: DispatchConfig;

  constructor(
    @InjectRepository(DispatchOfferEntity) private readonly offers: Repository<DispatchOfferEntity>,
    @InjectRepository(BookingEntity) private readonly bookings: Repository<BookingEntity>,
    @InjectQueue(DISPATCH_QUEUE) private readonly queue: Queue,
    private readonly dataSource: DataSource,
    private readonly drivers: DriverService,
    private readonly transitions: BookingTransitionService,
    private readonly gateway: DispatchGateway,
    config: ConfigService,
  ) {
    this.cfg = config.getOrThrow<DispatchConfig>('dispatch');
  }

  /** Begin (or continue) dispatch for a booking: offer to the next-nearest untried driver. */
  async offerNext(bookingId: string): Promise<void> {
    const booking = await this.bookings.findOne({ where: { id: bookingId } });
    if (!booking) return;
    if (booking.status !== BookingStatus.CREATED) return; // already assigned/cancelled

    const priorOffers = await this.offers.find({ where: { bookingId } });
    if (priorOffers.length >= this.cfg.maxAttempts) {
      this.logger.warn(
        `Dispatch exhausted for booking ${bookingId} after ${priorOffers.length} attempts`,
      );
      this.gateway.emitBookingStatus(booking.customerId, bookingId, {
        event: 'dispatch.exhausted',
        bookingId,
      });
      return;
    }

    const tried = priorOffers.map((o) => o.driverId);
    const [nearest] = await this.drivers.findNearestAvailable({
      lat: booking.pickup.lat,
      lng: booking.pickup.lng,
      vehicleTypeCode: booking.vehicleTypeCode,
      radiusMeters: this.cfg.radiusKm * 1000,
      excludeDriverIds: tried,
      limit: 1,
    });

    if (!nearest) {
      this.logger.warn(
        `No available driver for booking ${bookingId} (attempt ${priorOffers.length + 1})`,
      );
      this.gateway.emitBookingStatus(booking.customerId, bookingId, {
        event: 'dispatch.no_driver',
        bookingId,
      });
      return;
    }

    const expiresAt = new Date(Date.now() + this.cfg.acceptanceWindowSeconds * 1000);
    const offer = await this.offers.save(
      this.offers.create({
        bookingId,
        driverId: nearest.driverId,
        attempt: priorOffers.length + 1,
        status: DispatchOfferStatus.OFFERED,
        distanceMeters: String(nearest.distanceMeters),
        expiresAt,
      }),
    );

    // Push the offer to the driver in realtime.
    this.gateway.emitDriverOffer(nearest.userId, {
      event: 'dispatch.offer',
      offerId: offer.id,
      bookingId,
      vehicleTypeCode: booking.vehicleTypeCode,
      pickup: booking.pickup,
      drop: booking.drop,
      distanceMeters: nearest.distanceMeters,
      expiresAt,
    });

    // H4 FIX: the acceptance window is a delayed queue job, NOT a sleep inside a request.
    await this.queue.add(
      DispatchJob.OFFER_TIMEOUT,
      { offerId: offer.id, bookingId } satisfies OfferTimeoutJobData,
      {
        delay: this.cfg.acceptanceWindowSeconds * 1000,
        removeOnComplete: true,
        removeOnFail: true,
      },
    );
  }

  /**
   * A driver accepts an offer. Atomic: the booking row is locked, and only the first accept
   * wins — later accepts see the booking already assigned. Sibling offers are cancelled.
   */
  async accept(userId: string, offerId: string): Promise<{ bookingId: string }> {
    const driver = await this.drivers.getByUserId(userId);

    const ctx = await this.dataSource.transaction(async (manager) => {
      const offerRepo = manager.getRepository(DispatchOfferEntity);
      const bookingRepo = manager.getRepository(BookingEntity);

      const offer = await offerRepo.findOne({ where: { id: offerId } });
      if (!offer || offer.driverId !== driver.id) {
        throw new AppException(ErrorCode.DISPATCH_OFFER_NOT_FOUND, {
          message: 'Offer not found.',
        });
      }
      if (offer.status !== DispatchOfferStatus.OFFERED) {
        throw new AppException(ErrorCode.DISPATCH_OFFER_NOT_PENDING, {
          message: 'Offer is no longer pending.',
        });
      }
      if (offer.expiresAt.getTime() < Date.now()) {
        offer.status = DispatchOfferStatus.EXPIRED;
        await offerRepo.save(offer);
        throw new AppException(ErrorCode.DISPATCH_OFFER_EXPIRED, {
          message: 'Offer has expired.',
        });
      }

      const booking = await bookingRepo.findOne({
        where: { id: offer.bookingId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!booking)
        throw new AppException(ErrorCode.BOOKING_NOT_FOUND, { message: 'Booking not found.' });
      if (booking.status !== BookingStatus.CREATED) {
        throw new AppException(ErrorCode.BOOKING_ALREADY_ASSIGNED, {
          message: 'Booking is no longer available.',
        });
      }

      offer.status = DispatchOfferStatus.ACCEPTED;
      offer.respondedAt = new Date();
      await offerRepo.save(offer);

      // Cancel sibling offers for this booking.
      await offerRepo.update(
        { bookingId: offer.bookingId, status: DispatchOfferStatus.OFFERED },
        { status: DispatchOfferStatus.CANCELLED, respondedAt: new Date() },
      );

      return { bookingId: offer.bookingId, driverId: driver.id, customerId: booking.customerId };
    });

    // Side effects run after commit — the booking is now durably assigned.
    await this.transitions.transition(
      ctx.bookingId,
      BookingStatus.ASSIGNED,
      { type: 'driver', id: ctx.driverId },
      { metadata: { offerId, driverId: ctx.driverId }, patch: { assignedDriverId: ctx.driverId } },
    );
    await this.drivers.setAvailability(userId, DriverAvailability.ON_TRIP);
    this.gateway.emitBookingStatus(ctx.customerId, ctx.bookingId, {
      event: 'booking.assigned',
      bookingId: ctx.bookingId,
    });
    return { bookingId: ctx.bookingId };
  }

  /** A driver rejects an offer → immediately try the next-nearest driver. */
  async reject(userId: string, offerId: string): Promise<void> {
    const driver = await this.drivers.getByUserId(userId);
    const offer = await this.offers.findOne({ where: { id: offerId } });
    if (!offer || offer.driverId !== driver.id) {
      throw new AppException(ErrorCode.DISPATCH_OFFER_NOT_FOUND, { message: 'Offer not found.' });
    }
    if (offer.status === DispatchOfferStatus.OFFERED) {
      offer.status = DispatchOfferStatus.REJECTED;
      offer.respondedAt = new Date();
      await this.offers.save(offer);
    }
    await this.offerNext(offer.bookingId);
  }

  /**
   * Acceptance-window timeout handler (called by the queue processor). Idempotent: if the
   * offer is no longer pending (already accepted/rejected), do nothing; otherwise expire it
   * and offer the next driver.
   */
  async handleOfferTimeout(data: OfferTimeoutJobData): Promise<void> {
    const offer = await this.offers.findOne({ where: { id: data.offerId } });
    if (!offer || offer.status !== DispatchOfferStatus.OFFERED) return;
    offer.status = DispatchOfferStatus.EXPIRED;
    offer.respondedAt = new Date();
    await this.offers.save(offer);
    await this.offerNext(data.bookingId);
  }

  listOffersForDriver(driverId: string, statuses?: DispatchOfferStatus[]) {
    return this.offers.find({
      where: statuses ? { driverId, status: In(statuses) } : { driverId },
      order: { createdAt: 'DESC' },
    });
  }
}
