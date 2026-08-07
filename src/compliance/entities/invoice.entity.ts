import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../common/database/base.entity';
import { GstTreatment } from '../compliance.enums';

/**
 * A GST tax invoice for the transport service (§7.2). Sequential number per financial year.
 * IGST for interstate movement, CGST + SGST for intra-state. All amounts in paise. Immutable
 * once issued (regenerate is not offered — a credit note would supersede in a later milestone).
 */
@Entity({ name: 'invoices' })
export class InvoiceEntity extends BaseEntity {
  @Index('uq_invoices_booking', { unique: true })
  @Column({ name: 'booking_id', type: 'uuid' })
  bookingId!: string;

  @Index('uq_invoices_number', { unique: true })
  @Column({ name: 'invoice_number', type: 'varchar', length: 32 })
  invoiceNumber!: string;

  @Column({ name: 'financial_year', type: 'varchar', length: 9 })
  financialYear!: string;

  @Column({ name: 'customer_id', type: 'uuid' })
  customerId!: string;

  @Column({ name: 'gst_treatment', type: 'varchar', length: 16 })
  gstTreatment!: GstTreatment;

  @Column({ name: 'taxable_value_paise', type: 'bigint' })
  taxableValuePaise!: string;

  @Column({ name: 'cgst_paise', type: 'bigint', default: 0 })
  cgstPaise!: string;

  @Column({ name: 'sgst_paise', type: 'bigint', default: 0 })
  sgstPaise!: string;

  @Column({ name: 'igst_paise', type: 'bigint', default: 0 })
  igstPaise!: string;

  @Column({ name: 'total_paise', type: 'bigint' })
  totalPaise!: string;

  @Column({ name: 'seller_gstin', type: 'varchar', length: 32, nullable: true })
  sellerGstin!: string | null;

  @Column({ name: 'seller_legal_name', type: 'varchar', length: 256, nullable: true })
  sellerLegalName!: string | null;

  @Column({ name: 'issued_at', type: 'timestamptz', default: () => 'now()' })
  issuedAt!: Date;
}
