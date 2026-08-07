import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes } from 'crypto';
import { Repository } from 'typeorm';
import { AppException } from '../../common/errors/app-exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { PricingService } from '../../pricing/services/pricing.service';
import { FareBreakdown } from '../../pricing/services/fare-engine.service';
import { BookingEntity } from '../entities/booking.entity';
import { BookingQuoteEntity } from '../entities/booking-quote.entity';
import { BookingStatus, QuoteStatus } from '../booking.enums';
import { BookingLocation } from '../booking.types';

const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

import { ConfirmBookingDto } from '../dto/confirm-booking.dto';
import { BookingTransitionService, TransitionActor } from './booking-transition.service';
import { CancellationPolicyService } from './cancellation-policy.service';
import {
  BookingEventName,
  BookingCreatedEvent,
  BookingCancellationFeeEvent,
} from '../events/booking-events';

@Injectable()
export class BookingService {
  constructor(
    @InjectRepository(BookingEntity) private readonly bookings: Repository<BookingEntity>,
    @InjectRepository(BookingQuoteEntity) private readonly quotes: Repository<BookingQuoteEntity>,
    private readonly pricing: PricingService,
    private readonly transitions: BookingTransitionService,
    private readonly cancellationPolicy: CancellationPolicyService,
    private readonly events: EventEmitter2,
  ) {}

  private generateBookingCode(): string {
    // QS-<8 uppercase base36 chars> — short, human-quotable, collision-resistant enough
    // (uniqueness is enforced by the DB index; retried on the rare clash).
    return 'QS-' + randomBytes(6).toString('hex').slice(0, 8).toUpperCase();
  }

  /**
   * Confirm a quote into a booking. Validates ownership, quote status, TTL, and that the
   * active pricing version hasn't moved (QUOTE_EXPIRED forces a fresh quote). Idempotency is
   * handled at the controller via @Idempotent, so a double-tap can't create two bookings.
   */
  async confirm(customerId: string, dto: ConfirmBookingDto): Promise<BookingEntity> {
    const quote = await this.quotes.findOne({ where: { id: dto.quoteId } });
    if (!quote || quote.customerId !== customerId) {
      throw new AppException(ErrorCode.QUOTE_NOT_FOUND, { message: 'Quote not found.' });
    }
    if (quote.status === QuoteStatus.CONSUMED) {
      throw new AppException(ErrorCode.QUOTE_ALREADY_CONSUMED, {
        message: 'Quote already used for a booking.',
      });
    }
    if (quote.status === QuoteStatus.EXPIRED || quote.expiresAt.getTime() < Date.now()) {
      quote.status = QuoteStatus.EXPIRED;
      await this.quotes.save(quote);
      throw new AppException(ErrorCode.QUOTE_EXPIRED, {
        message: 'Quote has expired. Please request a fresh fare.',
      });
    }

    // Guard against a pricing change between quote and confirm.
    const active = await this.pricing.activePublishedVersion();
    if (!active || active.id !== quote.pricingVersionId) {
      quote.status = QuoteStatus.EXPIRED;
      await this.quotes.save(quote);
      throw new AppException(ErrorCode.QUOTE_EXPIRED, {
        message: 'Pricing has changed since this quote. Please request a fresh fare.',
      });
    }

    const booking = this.bookings.create({
      bookingCode: this.generateBookingCode(),
      customerId,
      categoryCode: quote.categoryCode,
      materialId: quote.materialId,
      vehicleTypeCode: quote.vehicleTypeCode,
      pickup: quote.pickup,
      drop: quote.drop,
      pickupState: quote.pickup.state,
      dropState: quote.drop.state,
      distanceKm: quote.distanceKm,
      declaredWeightKg: quote.declaredWeightKg,
      declaredGoodsValue: quote.declaredGoodsValue,
      materialPhotoKeys: dto.materialPhotoKeys ?? [],
      scheduledAt: dto.scheduledAt ? new Date(dto.scheduledAt) : null,
      extras: quote.extras,
      pricingVersionId: quote.pricingVersionId,
      fareBreakdown: quote.fareBreakdown,
      customerPayable: quote.customerPayable,
      quoteId: quote.id,
      status: BookingStatus.CREATED,
    });
    const saved = await this.bookings.save(booking);

    quote.status = QuoteStatus.CONSUMED;
    await this.quotes.save(quote);

    // Record the initial state and announce creation so dispatch (M7) can pick it up.
    await this.transitions.recordCreation(saved.id, customerId);
    const event: BookingCreatedEvent = {
      bookingId: saved.id,
      customerId,
      vehicleTypeCode: saved.vehicleTypeCode,
      categoryCode: saved.categoryCode,
      scheduledAt: saved.scheduledAt,
      pickup: { lat: saved.pickup.lat, lng: saved.pickup.lng },
    };
    this.events.emit(BookingEventName.CREATED, event);

    return saved;
  }

  /**
   * Create a booking directly from an accepted manual quotation (§4.1a). The Ops-set price is
   * the service subtotal; commission comes from the category rule. The resulting breakdown is
   * frozen onto the booking exactly like an instant booking, so dispatch, settlement, and
   * invoicing all work unchanged.
   */
  async createFromQuotation(input: {
    customerId: string;
    categoryCode: string;
    materialId: string;
    vehicleTypeCode: string;
    pickup: BookingLocation;
    drop: BookingLocation;
    distanceKm: number;
    declaredWeightKg: number;
    declaredGoodsValue: number;
    quotedAmount: number;
    commissionPct: number;
  }): Promise<BookingEntity> {
    const service = round2(input.quotedAmount);
    const commission = round2((service * input.commissionPct) / 100);
    const fareBreakdown: FareBreakdown = {
      baseFare: service,
      distanceFare: 0,
      weightSurcharge: 0,
      labour: 0,
      waiting: 0,
      additionalStops: 0,
      nightSurcharge: 0,
      commissionableSubtotal: service,
      serviceSubtotal: service,
      minimumFareApplied: false,
      couponCode: null,
      couponApplied: false,
      couponReason: null,
      couponDiscount: 0,
      discountedService: service,
      passThrough: 0,
      gst: 0,
      customerPayable: service,
      commissionPct: input.commissionPct,
      commission,
    };

    const booking: BookingEntity = this.bookings.create({
      bookingCode: this.generateBookingCode(),
      customerId: input.customerId,
      categoryCode: input.categoryCode,
      materialId: input.materialId,
      vehicleTypeCode: input.vehicleTypeCode,
      pickup: input.pickup,
      drop: input.drop,
      pickupState: input.pickup.state,
      dropState: input.drop.state,
      distanceKm: String(input.distanceKm),
      declaredWeightKg: String(input.declaredWeightKg),
      declaredGoodsValue: String(input.declaredGoodsValue),
      materialPhotoKeys: [],
      scheduledAt: null,
      extras: {},
      pricingVersionId: null,
      fareBreakdown,
      customerPayable: String(service),
      quoteId: null,
      status: BookingStatus.CREATED,
    });
    const saved = await this.bookings.save(booking);
    await this.transitions.recordCreation(saved.id, input.customerId);
    const event: BookingCreatedEvent = {
      bookingId: saved.id,
      customerId: input.customerId,
      vehicleTypeCode: saved.vehicleTypeCode,
      categoryCode: saved.categoryCode,
      scheduledAt: saved.scheduledAt,
      pickup: { lat: saved.pickup.lat, lng: saved.pickup.lng },
    };
    this.events.emit(BookingEventName.CREATED, event);
    return saved;
  }

  /** Preview the cancellation fee for the customer's booking (no state change). */
  async cancellationQuote(customerId: string, bookingId: string) {
    const booking = await this.getForCustomer(customerId, bookingId);
    return this.cancellationPolicy.quote(booking);
  }

  /** Customer cancels their own booking (allowed pre-transit), applying the stage-based fee. */
  async cancelByCustomer(
    customerId: string,
    bookingId: string,
    reason?: string,
  ): Promise<BookingEntity> {
    const booking = await this.getForCustomer(customerId, bookingId);
    const cancellable: BookingStatus[] = [
      BookingStatus.CREATED,
      BookingStatus.ASSIGNED,
      BookingStatus.DISPATCHED,
    ];
    if (!cancellable.includes(booking.status)) {
      throw new AppException(ErrorCode.BOOKING_NOT_CANCELLABLE, {
        message: `A booking in "${booking.status}" cannot be cancelled here.`,
        details: { status: booking.status },
      });
    }

    const quote = await this.cancellationPolicy.quote(booking);
    const actor: TransitionActor = { type: 'customer', id: customerId };
    const cancelled = await this.transitions.transition(bookingId, BookingStatus.CANCELLED, actor, {
      reason,
      metadata: { cancellationFee: quote.fee, free: quote.free },
    });

    // A fee is only charged once a driver is committed — compensate them via the ledger.
    if (!quote.free && quote.fee > 0 && quote.driverId) {
      const event: BookingCancellationFeeEvent = {
        bookingId,
        driverId: quote.driverId,
        feeRupees: quote.fee,
      };
      this.events.emit(BookingEventName.CANCELLATION_FEE, event);
    }
    return cancelled;
  }

  /** A customer's own bookings (newest first). */
  listForCustomer(customerId: string): Promise<BookingEntity[]> {
    return this.bookings.find({ where: { customerId }, order: { createdAt: 'DESC' } });
  }

  /** A single booking, scoped to its owner — never leaks another customer's booking. */
  async getForCustomer(customerId: string, id: string): Promise<BookingEntity> {
    const booking = await this.bookings.findOne({ where: { id } });
    if (!booking || booking.customerId !== customerId) {
      throw new AppException(ErrorCode.BOOKING_NOT_FOUND, { message: 'Booking not found.' });
    }
    return booking;
  }
}
