import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { AppException } from '../../common/errors/app-exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { DriverWalletEntity } from '../entities/driver-wallet.entity';
import { WalletLedgerEntryEntity } from '../entities/wallet-ledger-entry.entity';
import { LedgerEntryType } from '../settlement.enums';

export interface LedgerEntryInput {
  entryType: LedgerEntryType;
  amountPaise: number; // signed
  bookingId?: string | null;
  settlementId?: string | null;
  payoutId?: string | null;
  description?: string;
}

@Injectable()
export class WalletService {
  constructor(
    @InjectRepository(DriverWalletEntity) private readonly wallets: Repository<DriverWalletEntity>,
    @InjectRepository(WalletLedgerEntryEntity)
    private readonly ledger: Repository<WalletLedgerEntryEntity>,
  ) {}

  /** Get or create the driver's wallet. */
  async ensureWallet(driverId: string, manager?: EntityManager): Promise<DriverWalletEntity> {
    const repo = manager ? manager.getRepository(DriverWalletEntity) : this.wallets;
    let w = await repo.findOne({ where: { driverId } });
    if (!w) w = await repo.save(repo.create({ driverId, balancePaise: '0', currency: 'INR' }));
    return w;
  }

  async getByDriver(driverId: string): Promise<DriverWalletEntity> {
    const w = await this.wallets.findOne({ where: { driverId } });
    if (!w) throw new AppException(ErrorCode.WALLET_NOT_FOUND, { message: 'Wallet not found.' });
    return w;
  }

  listLedger(driverId: string, limit = 100): Promise<WalletLedgerEntryEntity[]> {
    return this.ledger.find({
      where: { driverId },
      order: { createdAt: 'DESC' },
      take: limit,
    });
  }

  /**
   * Apply one or more ledger entries atomically within a transaction, locking the wallet row
   * so concurrent settlements/payouts can't corrupt the running balance. Each entry records
   * the balance immediately after it. Returns the resulting entries.
   *
   * `allowNegative=false` (default) rejects a debit that would overdraw the wallet.
   */
  async applyEntries(
    manager: EntityManager,
    driverId: string,
    entries: LedgerEntryInput[],
    opts: { allowNegative?: boolean } = {},
  ): Promise<WalletLedgerEntryEntity[]> {
    const walletRepo = manager.getRepository(DriverWalletEntity);
    const ledgerRepo = manager.getRepository(WalletLedgerEntryEntity);

    // Lock the wallet row for the duration of the mutation.
    let wallet = await walletRepo.findOne({
      where: { driverId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!wallet) {
      // Create then re-fetch under lock (first-ever entry for this driver).
      await walletRepo.save(walletRepo.create({ driverId, balancePaise: '0', currency: 'INR' }));
      wallet = await walletRepo.findOne({
        where: { driverId },
        lock: { mode: 'pessimistic_write' },
      });
    }
    if (!wallet)
      throw new AppException(ErrorCode.WALLET_NOT_FOUND, { message: 'Wallet not found.' });

    let balance = Number(wallet.balancePaise);
    const saved: WalletLedgerEntryEntity[] = [];
    for (const e of entries) {
      const next = balance + e.amountPaise;
      if (next < 0 && !opts.allowNegative) {
        throw new AppException(ErrorCode.INSUFFICIENT_WALLET_BALANCE, {
          message: 'Wallet balance is insufficient for this debit.',
          details: { balancePaise: balance, attemptedPaise: e.amountPaise },
        });
      }
      balance = next;
      saved.push(
        await ledgerRepo.save(
          ledgerRepo.create({
            walletId: wallet.id,
            driverId,
            entryType: e.entryType,
            amountPaise: String(e.amountPaise),
            balanceAfterPaise: String(balance),
            bookingId: e.bookingId ?? null,
            settlementId: e.settlementId ?? null,
            payoutId: e.payoutId ?? null,
            description: e.description ?? null,
          }),
        ),
      );
    }

    wallet.balancePaise = String(balance);
    await walletRepo.save(wallet);
    return saved;
  }
}
