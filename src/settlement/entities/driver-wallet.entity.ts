import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../common/database/base.entity';

/**
 * A driver's wallet. balance_paise is stored as an integer (minor units) — money is never
 * held as floating point. The balance is always reconcilable as the sum of the wallet's
 * ledger entries (asserted by tests). Mutations happen under a row lock.
 */
@Entity({ name: 'driver_wallets' })
export class DriverWalletEntity extends BaseEntity {
  @Index('uq_driver_wallets_driver', { unique: true })
  @Column({ name: 'driver_id', type: 'uuid' })
  driverId!: string;

  @Column({ name: 'balance_paise', type: 'bigint', default: 0 })
  balancePaise!: string;

  @Column({ type: 'varchar', length: 3, default: 'INR' })
  currency!: string;
}
