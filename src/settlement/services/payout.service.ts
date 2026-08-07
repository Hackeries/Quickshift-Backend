import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AppException } from '../../common/errors/app-exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { AuditService } from '../../audit/audit.service';
import { PayoutEntity } from '../entities/payout.entity';
import { PayoutStatus, LedgerEntryType } from '../settlement.enums';
import { WalletService } from './wallet.service';
import { toPaise } from './settlement-calculator.service';

@Injectable()
export class PayoutService {
  constructor(
    @InjectRepository(PayoutEntity) private readonly payouts: Repository<PayoutEntity>,
    private readonly dataSource: DataSource,
    private readonly wallet: WalletService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Request a payout: debit the wallet (ledgered) and record a pending payout. Actual bank/UPI
   * disbursement is a gateway integration wired later — this records the intent and keeps the
   * ledger correct. The wallet debit is rejected if the balance is insufficient.
   */
  async requestPayout(
    driverId: string,
    amountRupees: number,
    requestedBy?: string,
  ): Promise<PayoutEntity> {
    const amountPaise = toPaise(amountRupees);
    if (amountPaise <= 0) {
      throw new AppException(ErrorCode.PAYOUT_INVALID_AMOUNT, {
        message: 'Payout amount must be positive.',
      });
    }

    const payout = await this.dataSource.transaction(async (manager) => {
      const payoutRepo = manager.getRepository(PayoutEntity);
      const row = await payoutRepo.save(
        payoutRepo.create({
          driverId,
          amountPaise: String(amountPaise),
          status: PayoutStatus.PENDING,
          requestedBy: requestedBy ?? null,
        }),
      );
      // Debit the wallet (rejects on insufficient balance).
      await this.wallet.applyEntries(manager, driverId, [
        {
          entryType: LedgerEntryType.PAYOUT,
          amountPaise: -amountPaise,
          payoutId: row.id,
          description: 'Payout requested',
        },
      ]);
      return row;
    });

    await this.audit.log({
      action: 'payout.request',
      entityType: 'payout',
      entityId: payout.id,
      after: { driverId, amountPaise: payout.amountPaise },
    });
    return payout;
  }

  list(driverId?: string): Promise<PayoutEntity[]> {
    return this.payouts.find({
      where: driverId ? { driverId } : {},
      order: { createdAt: 'DESC' },
      take: 200,
    });
  }
}
