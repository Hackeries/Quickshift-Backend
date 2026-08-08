import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, In, Repository } from 'typeorm';
import { AppException } from '../../common/errors/app-exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { BookingEntity } from '../entities/booking.entity';
import { BookingStatusHistoryEntity } from '../entities/booking-status-history.entity';
import { UserEntity } from '../../auth/entities/user.entity';
import { DriverProfileEntity } from '../../dispatch/entities/driver-profile.entity';

export interface AdminBookingListFilters {
  status?: string;
  city?: string;
  driverId?: string;
  customerId?: string;
  from?: string; // ISO date
  to?: string; // ISO date
  q?: string; // search: booking code
  limit: number;
  offset: number;
}

export interface AdminBookingSummary {
  id: string;
  bookingCode: string;
  status: string;
  createdAt: Date;
  pickupCity: string | null;
  dropCity: string | null;
  vehicleTypeCode: string | null;
  categoryCode: string | null;
  customer: { id: string; phone: string | null } | null;
  driver: { id: string; name: string | null } | null;
  customerPayable: string;
  paymentStatus: string;
}

/**
 * Read-only admin projection over existing booking data. No business logic — it shapes rows the
 * booking domain already owns into a paged list and a detail view for the ops console. Additive:
 * nothing here writes or changes state.
 */
@Injectable()
export class AdminBookingReadService {
  constructor(
    @InjectRepository(BookingEntity) private readonly bookings: Repository<BookingEntity>,
    @InjectRepository(BookingStatusHistoryEntity)
    private readonly history: Repository<BookingStatusHistoryEntity>,
    @InjectRepository(UserEntity) private readonly users: Repository<UserEntity>,
    @InjectRepository(DriverProfileEntity)
    private readonly drivers: Repository<DriverProfileEntity>,
  ) {}

  /** Paged, filtered booking summaries for the ops queue. Mirrors the audit-log limit/offset pattern. */
  async list(
    f: AdminBookingListFilters,
  ): Promise<{ items: AdminBookingSummary[]; total: number; limit: number; offset: number }> {
    const qb = this.bookings.createQueryBuilder('b');

    if (f.status) qb.andWhere('b.status = :status', { status: f.status });
    if (f.driverId) qb.andWhere('b.assigned_driver_id = :driverId', { driverId: f.driverId });
    if (f.customerId) qb.andWhere('b.customer_id = :customerId', { customerId: f.customerId });
    if (f.from) qb.andWhere('b.created_at >= :from', { from: f.from });
    if (f.to) qb.andWhere('b.created_at <= :to', { to: f.to });
    if (f.city) {
      // pickup/drop are jsonb; match either end's city case-insensitively.
      qb.andWhere(
        new Brackets((w) => {
          w.where(`b.pickup->>'city' ILIKE :city`, { city: `%${f.city}%` }).orWhere(
            `b.drop->>'city' ILIKE :city`,
            {
              city: `%${f.city}%`,
            },
          );
        }),
      );
    }
    if (f.q) qb.andWhere('b.booking_code ILIKE :q', { q: `%${f.q}%` });

    qb.orderBy('b.created_at', 'DESC').take(f.limit).skip(f.offset);

    const [rows, total] = await qb.getManyAndCount();

    // Resolve customer + driver display fields in bulk (avoid N+1).
    const customerIds = [...new Set(rows.map((r) => r.customerId).filter(Boolean))];
    const driverIds = [
      ...new Set(rows.map((r) => r.assignedDriverId).filter((x): x is string => !!x)),
    ];
    const [customers, driverProfiles] = await Promise.all([
      customerIds.length
        ? this.users.find({ where: { id: In(customerIds) } })
        : Promise.resolve([]),
      driverIds.length ? this.drivers.find({ where: { id: In(driverIds) } }) : Promise.resolve([]),
    ]);
    const customerById = new Map(customers.map((c) => [c.id, c]));
    const driverById = new Map(driverProfiles.map((d) => [d.id, d]));

    const items: AdminBookingSummary[] = rows.map((b) => ({
      id: b.id,
      bookingCode: b.bookingCode,
      status: b.status,
      createdAt: b.createdAt,
      pickupCity: b.pickup?.city ?? null,
      dropCity: b.drop?.city ?? null,
      vehicleTypeCode: b.vehicleTypeCode ?? null,
      categoryCode: b.categoryCode ?? null,
      customer: customerById.has(b.customerId)
        ? { id: b.customerId, phone: customerById.get(b.customerId)?.phone ?? null }
        : b.customerId
          ? { id: b.customerId, phone: null }
          : null,
      driver: b.assignedDriverId
        ? { id: b.assignedDriverId, name: driverById.get(b.assignedDriverId)?.displayName ?? null }
        : null,
      customerPayable: String(b.customerPayable),
      paymentStatus: b.paymentStatus,
    }));

    return { items, total, limit: f.limit, offset: f.offset };
  }

  /** One booking's full ops picture: core fields, frozen fare, and the immutable state timeline. */
  async detail(id: string) {
    const b = await this.bookings.findOne({ where: { id } });
    if (!b) throw new AppException(ErrorCode.BOOKING_NOT_FOUND, { message: 'Booking not found.' });

    const timeline = await this.history.find({
      where: { bookingId: id },
      order: { createdAt: 'ASC' },
    });
    const customer = b.customerId
      ? await this.users.findOne({ where: { id: b.customerId } })
      : null;
    const driver = b.assignedDriverId
      ? await this.drivers.findOne({ where: { id: b.assignedDriverId } })
      : null;

    return {
      id: b.id,
      bookingCode: b.bookingCode,
      status: b.status,
      createdAt: b.createdAt,
      category: b.categoryCode,
      vehicleTypeCode: b.vehicleTypeCode,
      materialId: b.materialId,
      pickup: b.pickup,
      drop: b.drop,
      declaredWeightKg: b.declaredWeightKg,
      declaredGoodsValue: b.declaredGoodsValue,
      distanceKm: b.distanceKm,
      customer: customer
        ? { id: customer.id, phone: customer.phone }
        : b.customerId
          ? { id: b.customerId, phone: null }
          : null,
      driver: driver
        ? { id: driver.id, name: driver.displayName, vehicleTypeCode: driver.vehicleTypeCode }
        : null,
      fareBreakdown: b.fareBreakdown,
      customerPayable: String(b.customerPayable),
      paymentStatus: b.paymentStatus,
      materialPhotoKeys: b.materialPhotoKeys ?? [],
      miningPermitNumber: b.miningPermitNumber,
      timeline: timeline.map((t) => ({
        fromStatus: t.fromStatus,
        toStatus: t.toStatus,
        actorType: t.actorType,
        actorId: t.actorId,
        reason: t.reason,
        at: t.createdAt,
      })),
    };
  }
}
