import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AppException } from '../../common/errors/app-exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { AuditService } from '../../audit/audit.service';
import { BookingEntity } from '../../booking/entities/booking.entity';
import { BookingStatus } from '../../booking/booking.enums';
import { CompanySettingsService } from '../../catalog/services/company-settings.service';
import { SettlementEntity } from '../entities/settlement.entity';
import { SettlementStatus, LedgerEntryType } from '../settlement.enums';
import { SettlementCalculator } from './settlement-calculator.service';
import { WalletService, LedgerEntryInput } from './wallet.service';

@Injectable()
export class SettlementService {
  private readonly logger = new Logger(SettlementService.name);

  constructor(
    @InjectRepository(SettlementEntity) private readonly settlements: Repository<SettlementEntity>,
    @InjectRepository(BookingEntity) private readonly bookings: Repository<BookingEntity>,
    private readonly dataSource: DataSource,
    private readonly calculator: SettlementCalculator,
    private readonly wallet: WalletService,
    private readonly companySettings: CompanySettingsService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Settle a delivered booking exactly once. Reads the FROZEN fare snapshot (never re-prices),
   * computes driver earning − commission − TDS in integer paise, and writes the settlement +
   * balanced ledger entries in a single transaction. Idempotent: a second call for the same
   * booking is a no-op returning the existing settlement.
   */
  async settleBooking(bookingId: string, actorId?: string): Promise<SettlementEntity> {
    const existing = await this.settlements.findOne({ where: { bookingId } });
    if (existing) return existing;

    const booking = await this.bookings.findOne({ where: { id: bookingId } });
    if (!booking)
      throw new AppException(ErrorCode.BOOKING_NOT_FOUND, { message: 'Booking not found.' });
    if (booking.status !== BookingStatus.DELIVERED) {
      throw new AppException(ErrorCode.BOOKING_NOT_DELIVERED, {
        message: `Only a delivered booking can be settled (status: ${booking.status}).`,
        details: { status: booking.status },
      });
    }
    if (!booking.assignedDriverId) {
      throw new AppException(ErrorCode.NOT_ASSIGNED_DRIVER, {
        message: 'Booking has no assigned driver.',
      });
    }

    const settings = await this.companySettings.get();
    const tdsRatePct = Number(settings.tdsRatePct);
    const amounts = this.calculator.compute(booking.fareBreakdown, tdsRatePct);

    const settlement = await this.dataSource.transaction(async (manager) => {
      // Re-check inside the transaction for idempotency under concurrency.
      const settleRepo = manager.getRepository(SettlementEntity);
      const already = await settleRepo.findOne({ where: { bookingId } });
      if (already) return already;

      const row = await settleRepo.save(
        settleRepo.create({
          bookingId,
          driverId: booking.assignedDriverId!,
          grossEarningPaise: String(amounts.grossEarningPaise),
          commissionPaise: String(amounts.commissionPaise),
          tdsPaise: String(amounts.tdsPaise),
          netEarningPaise: String(amounts.netEarningPaise),
          tdsRatePct: String(tdsRatePct),
          status: SettlementStatus.SETTLED,
        }),
      );

      // Balanced ledger entries — sum to net earning.
      const entries: LedgerEntryInput[] = [
        {
          entryType: LedgerEntryType.TRIP_EARNING,
          amountPaise: amounts.servicePaise,
          bookingId,
          settlementId: row.id,
          description: 'Trip service earning',
        },
      ];
      if (amounts.reimbursementPaise > 0) {
        entries.push({
          entryType: LedgerEntryType.REIMBURSEMENT,
          amountPaise: amounts.reimbursementPaise,
          bookingId,
          settlementId: row.id,
          description: 'Toll/parking/permit reimbursement',
        });
      }
      if (amounts.commissionPaise > 0) {
        entries.push({
          entryType: LedgerEntryType.COMMISSION_DEDUCTION,
          amountPaise: -amounts.commissionPaise,
          bookingId,
          settlementId: row.id,
          description: 'Platform commission',
        });
      }
      if (amounts.tdsPaise > 0) {
        entries.push({
          entryType: LedgerEntryType.TDS_DEDUCTION,
          amountPaise: -amounts.tdsPaise,
          bookingId,
          settlementId: row.id,
          description: `TDS @ ${tdsRatePct}%`,
        });
      }

      await this.wallet.applyEntries(manager, booking.assignedDriverId!, entries);
      return row;
    });

    await this.audit.log({
      action: 'settlement.create',
      entityType: 'settlement',
      entityId: settlement.id,
      after: {
        bookingId,
        netEarningPaise: settlement.netEarningPaise,
        tdsRatePct: settlement.tdsRatePct,
      },
    });
    if (actorId) this.logger.log(`Booking ${bookingId} settled by ${actorId}`);
    return settlement;
  }

  list(driverId?: string): Promise<SettlementEntity[]> {
    return this.settlements.find({
      where: driverId ? { driverId } : {},
      order: { settledAt: 'DESC' },
      take: 200,
    });
  }

  getByBooking(bookingId: string): Promise<SettlementEntity | null> {
    return this.settlements.findOne({ where: { bookingId } });
  }
}
