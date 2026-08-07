import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AppException } from '../../common/errors/app-exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { AuditService } from '../../audit/audit.service';
import { ServiceCategoryEntity } from '../entities/service-category.entity';
import { PricingMode } from '../catalog.enums';
import { CreateServiceCategoryDto, UpdateServiceCategoryDto } from '../dto/service-category.dto';

@Injectable()
export class ServiceCategoryService {
  constructor(
    @InjectRepository(ServiceCategoryEntity)
    private readonly repo: Repository<ServiceCategoryEntity>,
    private readonly audit: AuditService,
  ) {}

  list(opts: { includeInactive?: boolean } = {}) {
    return this.repo.find({
      where: opts.includeInactive ? {} : { isActive: true },
      order: { sortOrder: 'ASC', name: 'ASC' },
    });
  }

  async getByIdOrThrow(id: string): Promise<ServiceCategoryEntity> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row)
      throw new AppException(ErrorCode.CATEGORY_NOT_FOUND, { message: 'Category not found.' });
    return row;
  }

  async create(dto: CreateServiceCategoryDto): Promise<ServiceCategoryEntity> {
    const exists = await this.repo.findOne({ where: { code: dto.code } });
    if (exists)
      throw new AppException(ErrorCode.CATALOG_CODE_TAKEN, {
        message: 'Category code already exists.',
      });
    const row = this.repo.create({
      code: dto.code,
      name: dto.name,
      description: dto.description ?? null,
      pricingMode: dto.pricingMode ?? PricingMode.INSTANT,
      requiresPermitCheck: dto.requiresPermitCheck ?? false,
      sortOrder: dto.sortOrder ?? 0,
      isActive: dto.isActive ?? true,
    });
    const saved = await this.repo.save(row);
    await this.audit.log({
      action: 'catalog.category.create',
      entityType: 'service_category',
      entityId: saved.id,
      after: { code: saved.code },
    });
    return saved;
  }

  async update(id: string, dto: UpdateServiceCategoryDto): Promise<ServiceCategoryEntity> {
    const row = await this.getByIdOrThrow(id);
    if (dto.code !== undefined && dto.code !== row.code) {
      const clash = await this.repo.findOne({ where: { code: dto.code } });
      if (clash)
        throw new AppException(ErrorCode.CATALOG_CODE_TAKEN, {
          message: 'Category code already exists.',
        });
      row.code = dto.code;
    }
    if (dto.name !== undefined) row.name = dto.name;
    if (dto.description !== undefined) row.description = dto.description ?? null;
    if (dto.pricingMode !== undefined) row.pricingMode = dto.pricingMode;
    if (dto.requiresPermitCheck !== undefined) row.requiresPermitCheck = dto.requiresPermitCheck;
    if (dto.sortOrder !== undefined) row.sortOrder = dto.sortOrder;
    if (dto.isActive !== undefined) row.isActive = dto.isActive;
    const saved = await this.repo.save(row);
    await this.audit.log({
      action: 'catalog.category.update',
      entityType: 'service_category',
      entityId: saved.id,
      after: { code: saved.code },
    });
    return saved;
  }

  async deactivate(id: string): Promise<ServiceCategoryEntity> {
    const row = await this.getByIdOrThrow(id);
    row.isActive = false;
    const saved = await this.repo.save(row);
    await this.audit.log({
      action: 'catalog.category.deactivate',
      entityType: 'service_category',
      entityId: saved.id,
    });
    return saved;
  }
}
