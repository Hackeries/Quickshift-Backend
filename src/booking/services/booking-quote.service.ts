import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AppException } from '../../common/errors/app-exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { MaterialService } from '../../catalog/services/material.service';
import { VehicleTypeService } from '../../catalog/services/vehicle-type.service';
import { QuoteService } from '../../pricing/services/quote.service';
import { CompatVehicle } from '../../catalog/services/compatibility.service';
import { BookingCompatibilityService } from './booking-compatibility.service';
import { GeocodingService } from './geocoding.service';
import { DistanceService } from './distance.service';
import { BookingQuoteEntity } from '../entities/booking-quote.entity';
import { QuoteStatus } from '../booking.enums';
import { BookingLocation } from '../booking.types';
import { QuoteBookingDto } from '../dto/quote-booking.dto';

/** Minutes a persisted quote remains valid before confirmation must re-quote. */
const QUOTE_TTL_MINUTES = 15;

@Injectable()
export class BookingQuoteService {
  constructor(
    @InjectRepository(BookingQuoteEntity) private readonly quotes: Repository<BookingQuoteEntity>,
    private readonly materials: MaterialService,
    private readonly vehicleTypes: VehicleTypeService,
    private readonly compatibility: BookingCompatibilityService,
    private readonly pricing: QuoteService,
    private readonly geocoding: GeocodingService,
    private readonly distance: DistanceService,
  ) {}

  private toCompatVehicle(v: {
    code: string;
    capacityKg: number;
    hasCrane: boolean;
    isEnclosed: boolean;
    isFlatbed: boolean;
    maxLengthFt: string | null;
  }): CompatVehicle {
    return {
      code: v.code,
      capacityKg: v.capacityKg,
      hasCrane: v.hasCrane,
      isEnclosed: v.isEnclosed,
      isFlatbed: v.isFlatbed,
      maxLengthFt: v.maxLengthFt != null ? Number(v.maxLengthFt) : null,
    };
  }

  async createQuote(customerId: string, dto: QuoteBookingDto): Promise<BookingQuoteEntity> {
    // Resolve + validate the material and chosen vehicle (must be active).
    const material = await this.materials.getByIdOrThrow(dto.materialId);
    if (!material.isActive) {
      throw new AppException(ErrorCode.MATERIAL_INACTIVE, { message: 'Material is not active.' });
    }

    const fleet = await this.vehicleTypes.list(); // active only
    const chosen = fleet.find((v) => v.code === dto.vehicleTypeCode);
    if (!chosen) {
      throw new AppException(ErrorCode.VEHICLE_TYPE_INACTIVE, {
        message: `Vehicle type "${dto.vehicleTypeCode}" is not available.`,
      });
    }

    // Hard block: compatibility + weight, with a smallest-vehicle suggestion (audit H1).
    const compatMaterial = {
      allowedVehicleTypeCodes: material.allowedVehicleTypeCodes,
      needsCraneLoad: material.needsCraneLoad,
      needsWeatherproofing: material.needsWeatherproofing,
      oversized: material.oversized,
    };
    const verdict = this.compatibility.evaluate(
      compatMaterial,
      this.toCompatVehicle(chosen),
      dto.declaredWeightKg,
      fleet.map((v) => this.toCompatVehicle(v)),
    );
    if (!verdict.ok) {
      const isOverweight = verdict.reason === 'OVERWEIGHT';
      throw new AppException(
        isOverweight ? ErrorCode.VEHICLE_OVERWEIGHT : ErrorCode.VEHICLE_INCOMPATIBLE,
        {
          message: isOverweight
            ? `Declared weight ${dto.declaredWeightKg}kg exceeds ${chosen.name} capacity (${chosen.capacityKg}kg).`
            : `${chosen.name} cannot carry this material (${verdict.reason}).`,
          details: {
            reason: verdict.reason,
            chosenVehicleTypeCode: chosen.code,
            chosenCapacityKg: chosen.capacityKg,
            suggestedVehicleTypeCode: verdict.suggestion?.code ?? null,
            suggestedCapacityKg: verdict.suggestion?.capacityKg ?? null,
          },
        },
      );
    }

    // Enrich locations (stub) + resolve distance (stub) — the Maps seam.
    const pickup: BookingLocation = await this.geocoding.enrich(dto.pickup);
    const drop: BookingLocation = await this.geocoding.enrich(dto.drop);
    const distanceKm = await this.distance.resolveKm(pickup, drop, dto.distanceKm);

    // Price via the M4 engine (full breakdown incl. commission, stored for settlement).
    const { pricingVersionId, breakdown } = await this.pricing.simulate({
      vehicleTypeCode: dto.vehicleTypeCode,
      categoryCode: dto.categoryCode,
      distanceKm,
      declaredWeightKg: dto.declaredWeightKg,
      labourCount: dto.labourCount,
      waitingMinutes: dto.waitingMinutes,
      additionalStops: dto.additionalStops,
      isNight: dto.isNight,
      passThrough: dto.passThrough,
      couponCode: dto.couponCode,
    });

    const extras = {
      labourCount: dto.labourCount,
      waitingMinutes: dto.waitingMinutes,
      additionalStops: dto.additionalStops,
      isNight: dto.isNight,
      passThrough: dto.passThrough,
      couponCode: dto.couponCode,
    };

    const quote = this.quotes.create({
      customerId,
      categoryCode: dto.categoryCode,
      materialId: dto.materialId,
      vehicleTypeCode: dto.vehicleTypeCode,
      pickup,
      drop,
      distanceKm: String(distanceKm),
      declaredWeightKg: String(dto.declaredWeightKg),
      declaredGoodsValue: String(dto.declaredGoodsValue ?? 0),
      extras,
      pricingVersionId,
      fareBreakdown: breakdown,
      customerPayable: String(breakdown.customerPayable),
      status: QuoteStatus.ACTIVE,
      expiresAt: new Date(Date.now() + QUOTE_TTL_MINUTES * 60_000),
    });
    return this.quotes.save(quote);
  }
}
