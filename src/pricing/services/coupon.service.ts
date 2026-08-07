import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AppException } from '../../common/errors/app-exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { AuditService } from '../../audit/audit.service';
import { CouponEntity } from '../entities/coupon.entity';
import { ResolvedCoupon } from './fare-engine.service';
import { CreateCouponDto, UpdateCouponDto } from '../dto/coupon.dto';

@Injectable()
export class CouponService {
  constructor(
    @InjectRepository(CouponEntity) private readonly repo: Repository<CouponEntity>,
    private readonly audit: AuditService,
  ) {}

  list() {
    return this.repo.find({ order: { code: 'ASC' } });
  }

  async create(dto: CreateCouponDto): Promise<CouponEntity> {
    const exists = await this.repo.findOne({ where: { code: dto.code } });
    if (exists)
      throw new AppException(ErrorCode.CATALOG_CODE_TAKEN, {
        message: 'Coupon code already exists.',
      });
    const row = this.repo.create({
      code: dto.code,
      type: dto.type,
      value: String(dto.value),
      maxDiscount: dto.maxDiscount != null ? String(dto.maxDiscount) : null,
      minFare: String(dto.minFare ?? 0),
      validFrom: dto.validFrom ? new Date(dto.validFrom) : null,
      validTo: dto.validTo ? new Date(dto.validTo) : null,
      isActive: dto.isActive ?? true,
    });
    const saved = await this.repo.save(row);
    await this.audit.log({
      action: 'pricing.coupon.create',
      entityType: 'coupon',
      entityId: saved.id,
      after: { code: saved.code },
    });
    return saved;
  }

  async update(id: string, dto: UpdateCouponDto): Promise<CouponEntity> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) throw AppException.notFound('Coupon not found.');
    if (dto.value !== undefined) row.value = String(dto.value);
    if (dto.maxDiscount !== undefined)
      row.maxDiscount = dto.maxDiscount != null ? String(dto.maxDiscount) : null;
    if (dto.minFare !== undefined) row.minFare = String(dto.minFare);
    if (dto.validFrom !== undefined) row.validFrom = dto.validFrom ? new Date(dto.validFrom) : null;
    if (dto.validTo !== undefined) row.validTo = dto.validTo ? new Date(dto.validTo) : null;
    if (dto.isActive !== undefined) row.isActive = dto.isActive;
    const saved = await this.repo.save(row);
    await this.audit.log({
      action: 'pricing.coupon.update',
      entityType: 'coupon',
      entityId: saved.id,
      after: { code: saved.code },
    });
    return saved;
  }

  /**
   * Resolve a coupon by code into engine form. Hard errors for missing/inactive/expired;
   * the min-fare check is left to the engine (soft — coupon simply doesn't apply).
   */
  async resolveForCode(code: string, now: Date = new Date()): Promise<ResolvedCoupon> {
    const c = await this.repo.findOne({ where: { code } });
    if (!c) throw new AppException(ErrorCode.COUPON_NOT_FOUND, { message: 'Coupon not found.' });
    if (!c.isActive)
      throw new AppException(ErrorCode.COUPON_INACTIVE, { message: 'Coupon is not active.' });
    if (c.validFrom && now < c.validFrom)
      throw new AppException(ErrorCode.COUPON_EXPIRED, { message: 'Coupon is not yet valid.' });
    if (c.validTo && now > c.validTo)
      throw new AppException(ErrorCode.COUPON_EXPIRED, { message: 'Coupon has expired.' });
    return {
      code: c.code,
      type: c.type,
      value: Number(c.value),
      maxDiscount: c.maxDiscount != null ? Number(c.maxDiscount) : null,
      minFare: Number(c.minFare),
    };
  }
}
