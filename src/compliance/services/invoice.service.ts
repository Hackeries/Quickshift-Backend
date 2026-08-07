import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AppException } from '../../common/errors/app-exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { AuditService } from '../../audit/audit.service';
import { BookingEntity } from '../../booking/entities/booking.entity';
import { CompanySettingsService } from '../../catalog/services/company-settings.service';
import { InvoiceEntity } from '../entities/invoice.entity';
import { InvoiceCounterEntity } from '../entities/invoice-counter.entity';
import { financialYear, splitGst } from './compliance.util';

@Injectable()
export class InvoiceService {
  constructor(
    @InjectRepository(InvoiceEntity) private readonly invoices: Repository<InvoiceEntity>,
    @InjectRepository(BookingEntity) private readonly bookings: Repository<BookingEntity>,
    private readonly dataSource: DataSource,
    private readonly companySettings: CompanySettingsService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Generate the GST tax invoice for a booking, once. Idempotent (unique booking_id): a second
   * call returns the existing invoice. Number is gapless per financial year (locked counter).
   * IGST for interstate movement, CGST + SGST intra-state. Taxable value + GST come from the
   * frozen fare snapshot — never re-rated.
   */
  async generateForBooking(bookingId: string): Promise<InvoiceEntity> {
    const existing = await this.invoices.findOne({ where: { bookingId } });
    if (existing) return existing;

    const booking = await this.bookings.findOne({ where: { id: bookingId } });
    if (!booking)
      throw new AppException(ErrorCode.BOOKING_NOT_FOUND, { message: 'Booking not found.' });

    const settings = await this.companySettings.get();
    if (!settings.gstin) {
      throw new AppException(ErrorCode.COMPANY_GSTIN_NOT_CONFIGURED, {
        message: 'Company GSTIN is not configured; cannot issue a tax invoice.',
      });
    }

    const breakdown = booking.fareBreakdown;
    // Interstate for GST follows the goods movement (pickup vs drop state).
    const isInterstate =
      (booking.pickupState ?? '').trim().toLowerCase() !==
      (booking.dropState ?? '').trim().toLowerCase();
    // Taxable value = the service subtotal after discount (the GST base used by the fare engine).
    const taxableValue = Number(breakdown.discountedService ?? breakdown.serviceSubtotal);
    const gstAmount = Number(breakdown.gst ?? 0);
    const split = splitGst(taxableValue, gstAmount, isInterstate);

    const now = new Date();
    const fy = financialYear(now);

    const invoice = await this.dataSource.transaction(async (manager) => {
      const invRepo = manager.getRepository(InvoiceEntity);
      const already = await invRepo.findOne({ where: { bookingId } });
      if (already) return already;

      // Gapless sequence per FY under a row lock.
      const counterRepo = manager.getRepository(InvoiceCounterEntity);
      let counter = await counterRepo.findOne({
        where: { financialYear: fy },
        lock: { mode: 'pessimistic_write' },
      });
      if (!counter) {
        await counterRepo.save(counterRepo.create({ financialYear: fy, lastSeq: 0 }));
        counter = await counterRepo.findOne({
          where: { financialYear: fy },
          lock: { mode: 'pessimistic_write' },
        });
      }
      counter!.lastSeq += 1;
      await counterRepo.save(counter!);

      const prefix = settings.invoicePrefix || 'INV';
      const invoiceNumber = `${prefix}/${fy}/${String(counter!.lastSeq).padStart(5, '0')}`;

      return invRepo.save(
        invRepo.create({
          bookingId,
          invoiceNumber,
          financialYear: fy,
          customerId: booking.customerId,
          gstTreatment: split.treatment,
          taxableValuePaise: String(split.taxableValuePaise),
          cgstPaise: String(split.cgstPaise),
          sgstPaise: String(split.sgstPaise),
          igstPaise: String(split.igstPaise),
          totalPaise: String(split.totalPaise),
          sellerGstin: settings.gstin,
          sellerLegalName: settings.legalName,
          issuedAt: now,
        }),
      );
    });

    await this.audit.log({
      action: 'invoice.generate',
      entityType: 'invoice',
      entityId: invoice.id,
      after: { bookingId, invoiceNumber: invoice.invoiceNumber },
    });
    return invoice;
  }

  getByBooking(bookingId: string): Promise<InvoiceEntity | null> {
    return this.invoices.findOne({ where: { bookingId } });
  }

  list(customerId?: string): Promise<InvoiceEntity[]> {
    return this.invoices.find({
      where: customerId ? { customerId } : {},
      order: { issuedAt: 'DESC' },
      take: 200,
    });
  }
}
