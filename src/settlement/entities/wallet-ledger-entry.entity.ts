import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../common/database/base.entity';
import { LedgerEntryType } from '../settlement.enums';

/**
 * An immutable, append-only ledger entry. Every wallet mutation writes one; amount_paise is
 * signed and balance_after_paise records the running balance immediately after this entry,
 * so the ledger is self-verifying. Never updated or deleted.
 */
@Entity({ name: 'wallet_ledger_entries' })
@Index('ix_wallet_ledger_wallet', ['walletId'])
@Index('ix_wallet_ledger_booking', ['bookingId'])
export class WalletLedgerEntryEntity extends BaseEntity {
  @Column({ name: 'wallet_id', type: 'uuid' })
  walletId!: string;

  @Column({ name: 'driver_id', type: 'uuid' })
  driverId!: string;

  @Column({ name: 'entry_type', type: 'varchar', length: 24 })
  entryType!: LedgerEntryType;

  /** Signed minor units: credits > 0, debits < 0. */
  @Column({ name: 'amount_paise', type: 'bigint' })
  amountPaise!: string;

  @Column({ name: 'balance_after_paise', type: 'bigint' })
  balanceAfterPaise!: string;

  @Column({ name: 'booking_id', type: 'uuid', nullable: true })
  bookingId!: string | null;

  @Column({ name: 'settlement_id', type: 'uuid', nullable: true })
  settlementId!: string | null;

  @Column({ name: 'payout_id', type: 'uuid', nullable: true })
  payoutId!: string | null;

  @Column({ type: 'text', nullable: true })
  description!: string | null;
}
