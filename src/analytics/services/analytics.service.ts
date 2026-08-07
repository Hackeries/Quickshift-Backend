import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BookingEntity } from '../../booking/entities/booking.entity';
import { BookingStatus } from '../../booking/booking.enums';
import { SettlementEntity } from '../../settlement/entities/settlement.entity';
import { DriverProfileEntity } from '../../dispatch/entities/driver-profile.entity';
import { ClaimEntity } from '../../claims/entities/claim.entity';
import { toRupees } from '../../settlement/services/settlement-calculator.service';
import { operationalRates } from './analytics.util';

@Injectable()
export class AnalyticsService {
  constructor(
    @InjectRepository(BookingEntity) private readonly bookings: Repository<BookingEntity>,
    @InjectRepository(SettlementEntity) private readonly settlements: Repository<SettlementEntity>,
    @InjectRepository(DriverProfileEntity)
    private readonly drivers: Repository<DriverProfileEntity>,
    @InjectRepository(ClaimEntity) private readonly claims: Repository<ClaimEntity>,
  ) {}

  /** Headline operational overview for the ops dashboard. */
  async overview() {
    // Booking funnel.
    const statusRows = await this.bookings
      .createQueryBuilder('b')
      .select('b.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .groupBy('b.status')
      .getRawMany<{ status: string; count: string }>();
    const byStatus: Record<string, number> = {};
    let totalBookings = 0;
    for (const r of statusRows) {
      const n = Number(r.count);
      byStatus[r.status] = n;
      totalBookings += n;
    }

    // GMV = customer payable across non-cancelled bookings.
    const gmvRow = await this.bookings
      .createQueryBuilder('b')
      .select('COALESCE(SUM(b.customer_payable), 0)', 'gmv')
      .where('b.status != :cancelled', { cancelled: BookingStatus.CANCELLED })
      .getRawOne<{ gmv: string }>();
    const gmv = Number(gmvRow?.gmv ?? 0);

    // Settlement totals (paise).
    const settleRow = await this.settlements
      .createQueryBuilder('s')
      .select('COALESCE(SUM(s.gross_earning_paise), 0)', 'gross')
      .addSelect('COALESCE(SUM(s.commission_paise), 0)', 'commission')
      .addSelect('COALESCE(SUM(s.tds_paise), 0)', 'tds')
      .addSelect('COALESCE(SUM(s.net_earning_paise), 0)', 'net')
      .addSelect('COUNT(*)', 'count')
      .getRawOne<{ gross: string; commission: string; tds: string; net: string; count: string }>();

    // Drivers.
    const totalDrivers = await this.drivers.count();
    const verifiedDrivers = await this.drivers.count({ where: { isVerified: true } });
    const ratingRow = await this.drivers
      .createQueryBuilder('d')
      .select('COALESCE(AVG(NULLIF(d.rating_avg, 0)), 0)', 'avg')
      .getRawOne<{ avg: string }>();

    // Claims by status.
    const claimRows = await this.claims
      .createQueryBuilder('c')
      .select('c.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .groupBy('c.status')
      .getRawMany<{ status: string; count: string }>();
    const claimsByStatus: Record<string, number> = {};
    for (const r of claimRows) claimsByStatus[r.status] = Number(r.count);

    const rates = operationalRates({ total: totalBookings, byStatus });

    return {
      bookings: {
        total: totalBookings,
        byStatus,
        cancellationRate: rates.cancellationRate,
        fulfilmentRate: rates.fulfilmentRate,
      },
      revenue: {
        gmv,
        commission: toRupees(Number(settleRow?.commission ?? 0)),
        tds: toRupees(Number(settleRow?.tds ?? 0)),
        netSettledToDrivers: toRupees(Number(settleRow?.net ?? 0)),
        settlementCount: Number(settleRow?.count ?? 0),
      },
      drivers: {
        total: totalDrivers,
        verified: verifiedDrivers,
        avgRating: Math.round(Number(ratingRow?.avg ?? 0) * 100) / 100,
      },
      claims: { byStatus: claimsByStatus },
    };
  }

  /** Daily booking counts over the last N days (for a trend chart). */
  async bookingsTrend(days = 30) {
    const rows = await this.bookings
      .createQueryBuilder('b')
      .select("to_char(date_trunc('day', b.created_at), 'YYYY-MM-DD')", 'day')
      .addSelect('COUNT(*)', 'count')
      .where("b.created_at >= now() - (:days || ' days')::interval", { days })
      .groupBy('day')
      .orderBy('day', 'ASC')
      .getRawMany<{ day: string; count: string }>();
    return rows.map((r) => ({ day: r.day, count: Number(r.count) }));
  }

  /** Top drivers by completed settlements and net earnings. */
  async topDrivers(limit = 10) {
    const rows = await this.settlements
      .createQueryBuilder('s')
      .select('s.driver_id', 'driverId')
      .addSelect('COUNT(*)', 'trips')
      .addSelect('COALESCE(SUM(s.net_earning_paise), 0)', 'net')
      .groupBy('s.driver_id')
      .orderBy('net', 'DESC')
      .limit(limit)
      .getRawMany<{ driverId: string; trips: string; net: string }>();
    return rows.map((r) => ({
      driverId: r.driverId,
      trips: Number(r.trips),
      netEarnings: toRupees(Number(r.net)),
    }));
  }
}
