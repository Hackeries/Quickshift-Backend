/** Ledger entry types. Signed amounts: credits positive, debits negative. */
export enum LedgerEntryType {
  TRIP_EARNING = 'trip_earning',
  REIMBURSEMENT = 'reimbursement',
  COMMISSION_DEDUCTION = 'commission_deduction',
  TDS_DEDUCTION = 'tds_deduction',
  CANCELLATION_FEE = 'cancellation_fee',
  CLAIM_CHARGE = 'claim_charge',
  PAYOUT = 'payout',
  ADJUSTMENT = 'adjustment',
}

export enum SettlementStatus {
  SETTLED = 'settled',
  REVERSED = 'reversed',
}

export enum PayoutStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  PAID = 'paid',
  FAILED = 'failed',
}
