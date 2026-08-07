import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DriverWalletEntity } from '../entities/driver-wallet.entity';
import { WalletLedgerEntryEntity } from '../entities/wallet-ledger-entry.entity';

export interface ReconciliationResult {
  walletsChecked: number;
  mismatches: Array<{ driverId: string; balancePaise: number; ledgerSumPaise: number }>;
}

/**
 * Financial integrity guard: every wallet's stored balance must equal the sum of its ledger
 * entries. This invariant is asserted in unit tests; in production it is also swept nightly
 * against real data, because a drift means a real accounting bug and must page someone.
 */
@Injectable()
export class ReconciliationJob {
  private readonly logger = new Logger(ReconciliationJob.name);

  constructor(
    @InjectRepository(DriverWalletEntity) private readonly wallets: Repository<DriverWalletEntity>,
    @InjectRepository(WalletLedgerEntryEntity)
    private readonly ledger: Repository<WalletLedgerEntryEntity>,
  ) {}

  async reconcile(): Promise<ReconciliationResult> {
    const wallets = await this.wallets.find();
    const mismatches: ReconciliationResult['mismatches'] = [];
    for (const w of wallets) {
      const row = await this.ledger
        .createQueryBuilder('l')
        .select('COALESCE(SUM(l.amount_paise), 0)', 'sum')
        .where('l.driver_id = :driverId', { driverId: w.driverId })
        .getRawOne<{ sum: string }>();
      const ledgerSum = Number(row?.sum ?? 0);
      const balance = Number(w.balancePaise);
      if (ledgerSum !== balance) {
        mismatches.push({ driverId: w.driverId, balancePaise: balance, ledgerSumPaise: ledgerSum });
      }
    }
    if (mismatches.length > 0) {
      this.logger.error(
        `WALLET RECONCILIATION FAILED for ${mismatches.length} wallet(s): ${JSON.stringify(mismatches)}`,
      );
    } else {
      this.logger.log(`Wallet reconciliation OK — ${wallets.length} wallet(s) balanced.`);
    }
    return { walletsChecked: wallets.length, mismatches };
  }

  @Cron(CronExpression.EVERY_DAY_AT_3AM, { name: 'wallet-reconciliation' })
  async nightly(): Promise<void> {
    await this.reconcile();
  }
}
