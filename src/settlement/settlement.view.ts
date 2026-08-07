import { toRupees } from './services/settlement-calculator.service';
import { DriverWalletEntity } from './entities/driver-wallet.entity';
import { WalletLedgerEntryEntity } from './entities/wallet-ledger-entry.entity';
import { SettlementEntity } from './entities/settlement.entity';
import { PayoutEntity } from './entities/payout.entity';

export const walletView = (w: DriverWalletEntity) => ({
  driverId: w.driverId,
  balance: toRupees(Number(w.balancePaise)),
  balancePaise: Number(w.balancePaise),
  currency: w.currency,
});

export const ledgerView = (e: WalletLedgerEntryEntity) => ({
  id: e.id,
  entryType: e.entryType,
  amount: toRupees(Number(e.amountPaise)),
  balanceAfter: toRupees(Number(e.balanceAfterPaise)),
  bookingId: e.bookingId,
  settlementId: e.settlementId,
  payoutId: e.payoutId,
  description: e.description,
  at: e.createdAt,
});

export const settlementView = (s: SettlementEntity) => ({
  id: s.id,
  bookingId: s.bookingId,
  driverId: s.driverId,
  grossEarning: toRupees(Number(s.grossEarningPaise)),
  commission: toRupees(Number(s.commissionPaise)),
  tds: toRupees(Number(s.tdsPaise)),
  netEarning: toRupees(Number(s.netEarningPaise)),
  tdsRatePct: Number(s.tdsRatePct),
  status: s.status,
  settledAt: s.settledAt,
});

export const payoutView = (p: PayoutEntity) => ({
  id: p.id,
  driverId: p.driverId,
  amount: toRupees(Number(p.amountPaise)),
  status: p.status,
  reference: p.reference,
  requestedAt: p.createdAt,
  processedAt: p.processedAt,
});
