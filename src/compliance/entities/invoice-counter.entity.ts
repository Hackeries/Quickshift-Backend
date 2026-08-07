import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../common/database/base.entity';

/** Per-financial-year invoice sequence. Incremented under a row lock for gapless numbering. */
@Entity({ name: 'invoice_counters' })
export class InvoiceCounterEntity extends BaseEntity {
  @Index('uq_invoice_counters_fy', { unique: true })
  @Column({ name: 'financial_year', type: 'varchar', length: 9 })
  financialYear!: string;

  @Column({ name: 'last_seq', type: 'int', default: 0 })
  lastSeq!: number;
}
