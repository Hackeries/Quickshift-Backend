import { FareBreakdown } from '../pricing/services/fare-engine.service';
import { BookingEntity } from './entities/booking.entity';
import { BookingQuoteEntity } from './entities/booking-quote.entity';

/** Remove platform-internal commission fields from a fare breakdown. */
export function stripCommission(
  b: FareBreakdown,
): Omit<FareBreakdown, 'commission' | 'commissionPct'> {
  const { commission, commissionPct, ...customerFacing } = b;
  void commission;
  void commissionPct;
  return customerFacing;
}

export function quoteView(q: BookingQuoteEntity) {
  return {
    quoteId: q.id,
    categoryCode: q.categoryCode,
    materialId: q.materialId,
    vehicleTypeCode: q.vehicleTypeCode,
    pickup: q.pickup,
    drop: q.drop,
    distanceKm: Number(q.distanceKm),
    declaredWeightKg: Number(q.declaredWeightKg),
    declaredGoodsValue: Number(q.declaredGoodsValue),
    fare: stripCommission(q.fareBreakdown),
    customerPayable: Number(q.customerPayable),
    expiresAt: q.expiresAt,
  };
}

export function bookingView(b: BookingEntity) {
  return {
    id: b.id,
    bookingCode: b.bookingCode,
    status: b.status,
    categoryCode: b.categoryCode,
    materialId: b.materialId,
    vehicleTypeCode: b.vehicleTypeCode,
    pickup: b.pickup,
    drop: b.drop,
    distanceKm: Number(b.distanceKm),
    declaredWeightKg: Number(b.declaredWeightKg),
    declaredGoodsValue: Number(b.declaredGoodsValue),
    materialPhotoKeys: b.materialPhotoKeys,
    scheduledAt: b.scheduledAt,
    fare: stripCommission(b.fareBreakdown),
    customerPayable: Number(b.customerPayable),
    createdAt: b.createdAt,
  };
}
