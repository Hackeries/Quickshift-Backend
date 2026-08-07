import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AppException } from '../../common/errors/app-exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { AuditService } from '../../audit/audit.service';
import { BookingService } from '../../booking/services/booking.service';
import { ServiceCategoryEntity } from '../../catalog/entities/service-category.entity';
import { CommissionService } from '../../pricing/services/commission.service';
import { PricingMode } from '../../catalog/catalog.enums';
import { toPaise, toRupees } from '../../settlement/services/settlement-calculator.service';
import { QuotationRequestEntity } from '../entities/quotation-request.entity';
import { QuotationStatus } from '../quotation.enums';
import { CreateQuotationDto } from '../dto/create-quotation.dto';
import { ProvideQuoteDto } from '../dto/provide-quote.dto';

@Injectable()
export class QuotationService {
  constructor(
    @InjectRepository(QuotationRequestEntity)
    private readonly quotations: Repository<QuotationRequestEntity>,
    @InjectRepository(ServiceCategoryEntity)
    private readonly categories: Repository<ServiceCategoryEntity>,
    private readonly commission: CommissionService,
    private readonly bookingService: BookingService,
    private readonly audit: AuditService,
  ) {}

  /** Customer files a quotation request for a quotation-mode category. */
  async request(customerId: string, dto: CreateQuotationDto): Promise<QuotationRequestEntity> {
    const category = await this.categories.findOne({ where: { code: dto.categoryCode } });
    if (!category) {
      throw new AppException(ErrorCode.CATEGORY_NOT_QUOTATION, {
        message: 'Unknown service category.',
      });
    }
    if (category.pricingMode !== PricingMode.QUOTATION) {
      throw new AppException(ErrorCode.CATEGORY_NOT_QUOTATION, {
        message: 'This category is priced instantly — use the standard quote/booking flow.',
      });
    }
    const row = await this.quotations.save(
      this.quotations.create({
        customerId,
        categoryCode: dto.categoryCode,
        materialId: dto.materialId,
        vehicleTypeCode: dto.vehicleTypeCode,
        pickup: dto.pickup,
        drop: dto.drop,
        distanceKm: String(dto.distanceKm ?? 0),
        declaredWeightKg: String(dto.declaredWeightKg ?? 0),
        declaredGoodsValue: String(dto.declaredGoodsValue ?? 0),
        description: dto.description ?? null,
        photoKeys: dto.photoKeys ?? [],
        status: QuotationStatus.REQUESTED,
      }),
    );
    await this.audit.log({
      action: 'quotation.request',
      entityType: 'quotation',
      entityId: row.id,
    });
    return row;
  }

  listForCustomer(customerId: string): Promise<QuotationRequestEntity[]> {
    return this.quotations.find({ where: { customerId }, order: { createdAt: 'DESC' } });
  }

  list(status?: QuotationStatus): Promise<QuotationRequestEntity[]> {
    return this.quotations.find({
      where: status ? { status } : {},
      order: { createdAt: 'DESC' },
      take: 200,
    });
  }

  async getForCustomer(customerId: string, id: string): Promise<QuotationRequestEntity> {
    const q = await this.quotations.findOne({ where: { id } });
    if (!q || q.customerId !== customerId) {
      throw new AppException(ErrorCode.QUOTATION_NOT_FOUND, { message: 'Quotation not found.' });
    }
    return q;
  }

  private async getOrThrow(id: string): Promise<QuotationRequestEntity> {
    const q = await this.quotations.findOne({ where: { id } });
    if (!q)
      throw new AppException(ErrorCode.QUOTATION_NOT_FOUND, { message: 'Quotation not found.' });
    return q;
  }

  /** Ops prices a requested quotation. Sets an expiry window. */
  async provideQuote(
    id: string,
    adminId: string,
    dto: ProvideQuoteDto,
  ): Promise<QuotationRequestEntity> {
    const q = await this.getOrThrow(id);
    if (q.status !== QuotationStatus.REQUESTED && q.status !== QuotationStatus.QUOTED) {
      throw new AppException(ErrorCode.QUOTATION_INVALID_STATE, {
        message: `A "${q.status}" quotation cannot be (re)priced.`,
      });
    }
    q.quotedAmountPaise = String(toPaise(dto.amount));
    q.quoteNotes = dto.notes ?? null;
    q.quotedBy = adminId;
    q.quotedAt = new Date();
    q.status = QuotationStatus.QUOTED;
    const validHours = dto.validForHours ?? 48;
    q.expiresAt = new Date(Date.now() + validHours * 3600 * 1000);
    const saved = await this.quotations.save(q);
    await this.audit.log({
      action: 'quotation.quote',
      entityType: 'quotation',
      entityId: id,
      after: { amountPaise: q.quotedAmountPaise },
    });
    return saved;
  }

  /** Customer accepts a quoted price → converts to a booking. */
  async accept(
    customerId: string,
    id: string,
  ): Promise<{ quotation: QuotationRequestEntity; bookingId: string }> {
    const q = await this.getForCustomer(customerId, id);
    if (q.status !== QuotationStatus.QUOTED) {
      throw new AppException(ErrorCode.QUOTATION_INVALID_STATE, {
        message: `Only a quoted quotation can be accepted (status: ${q.status}).`,
      });
    }
    if (q.expiresAt && q.expiresAt.getTime() < Date.now()) {
      q.status = QuotationStatus.EXPIRED;
      await this.quotations.save(q);
      throw new AppException(ErrorCode.QUOTATION_EXPIRED, {
        message: 'This quotation has expired.',
      });
    }

    const commissionPct = await this.commission.resolvePct(q.categoryCode).catch(() => 0);
    const booking = await this.bookingService.createFromQuotation({
      customerId,
      categoryCode: q.categoryCode,
      materialId: q.materialId,
      vehicleTypeCode: q.vehicleTypeCode,
      pickup: q.pickup,
      drop: q.drop,
      distanceKm: Number(q.distanceKm),
      declaredWeightKg: Number(q.declaredWeightKg),
      declaredGoodsValue: Number(q.declaredGoodsValue),
      quotedAmount: toRupees(Number(q.quotedAmountPaise)),
      commissionPct,
    });

    q.status = QuotationStatus.ACCEPTED;
    q.bookingId = booking.id;
    const saved = await this.quotations.save(q);
    await this.audit.log({
      action: 'quotation.accept',
      entityType: 'quotation',
      entityId: id,
      after: { bookingId: booking.id },
    });
    return { quotation: saved, bookingId: booking.id };
  }

  /** Customer or ops rejects a quotation. */
  async reject(
    id: string,
    actorId: string,
    byCustomerId?: string,
  ): Promise<QuotationRequestEntity> {
    const q = byCustomerId
      ? await this.getForCustomer(byCustomerId, id)
      : await this.getOrThrow(id);
    if (q.status === QuotationStatus.ACCEPTED) {
      throw new AppException(ErrorCode.QUOTATION_INVALID_STATE, {
        message: 'An accepted quotation cannot be rejected.',
      });
    }
    q.status = QuotationStatus.REJECTED;
    const saved = await this.quotations.save(q);
    await this.audit.log({
      action: 'quotation.reject',
      entityType: 'quotation',
      entityId: id,
      before: { actorId },
    });
    return saved;
  }
}
