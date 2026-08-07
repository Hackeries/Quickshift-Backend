import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AppException } from '../../common/errors/app-exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { AuditService } from '../../audit/audit.service';
import { KycDocumentTypeEntity } from '../entities/kyc-document-type.entity';
import { CreateKycDocumentTypeDto, UpdateKycDocumentTypeDto } from '../dto/kyc-document-type.dto';

@Injectable()
export class KycDocumentTypeService {
  constructor(
    @InjectRepository(KycDocumentTypeEntity)
    private readonly repo: Repository<KycDocumentTypeEntity>,
    private readonly audit: AuditService,
  ) {}

  list(opts: { includeInactive?: boolean } = {}) {
    return this.repo.find({
      where: opts.includeInactive ? {} : { isActive: true },
      order: { sortOrder: 'ASC', name: 'ASC' },
    });
  }

  async getByIdOrThrow(id: string): Promise<KycDocumentTypeEntity> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row)
      throw new AppException(ErrorCode.KYC_DOCUMENT_TYPE_NOT_FOUND, {
        message: 'KYC document type not found.',
      });
    return row;
  }

  async create(dto: CreateKycDocumentTypeDto): Promise<KycDocumentTypeEntity> {
    const exists = await this.repo.findOne({ where: { code: dto.code } });
    if (exists)
      throw new AppException(ErrorCode.CATALOG_CODE_TAKEN, {
        message: 'KYC document code already exists.',
      });
    const row = this.repo.create({
      code: dto.code,
      name: dto.name,
      appliesTo: dto.appliesTo,
      isMandatory: dto.isMandatory ?? true,
      requiresExpiry: dto.requiresExpiry ?? false,
      suspendOnExpiry: dto.suspendOnExpiry ?? false,
      sortOrder: dto.sortOrder ?? 0,
      isActive: dto.isActive ?? true,
    });
    const saved = await this.repo.save(row);
    await this.audit.log({
      action: 'catalog.kyc_document_type.create',
      entityType: 'kyc_document_type',
      entityId: saved.id,
      after: { code: saved.code, suspendOnExpiry: saved.suspendOnExpiry },
    });
    return saved;
  }

  async update(id: string, dto: UpdateKycDocumentTypeDto): Promise<KycDocumentTypeEntity> {
    const row = await this.getByIdOrThrow(id);
    if (dto.code !== undefined && dto.code !== row.code) {
      const clash = await this.repo.findOne({ where: { code: dto.code } });
      if (clash)
        throw new AppException(ErrorCode.CATALOG_CODE_TAKEN, {
          message: 'KYC document code already exists.',
        });
      row.code = dto.code;
    }
    if (dto.name !== undefined) row.name = dto.name;
    if (dto.appliesTo !== undefined) row.appliesTo = dto.appliesTo;
    if (dto.isMandatory !== undefined) row.isMandatory = dto.isMandatory;
    if (dto.requiresExpiry !== undefined) row.requiresExpiry = dto.requiresExpiry;
    if (dto.suspendOnExpiry !== undefined) row.suspendOnExpiry = dto.suspendOnExpiry;
    if (dto.sortOrder !== undefined) row.sortOrder = dto.sortOrder;
    if (dto.isActive !== undefined) row.isActive = dto.isActive;
    const saved = await this.repo.save(row);
    await this.audit.log({
      action: 'catalog.kyc_document_type.update',
      entityType: 'kyc_document_type',
      entityId: saved.id,
      after: { code: saved.code, suspendOnExpiry: saved.suspendOnExpiry },
    });
    return saved;
  }

  async deactivate(id: string): Promise<KycDocumentTypeEntity> {
    const row = await this.getByIdOrThrow(id);
    row.isActive = false;
    const saved = await this.repo.save(row);
    await this.audit.log({
      action: 'catalog.kyc_document_type.deactivate',
      entityType: 'kyc_document_type',
      entityId: saved.id,
    });
    return saved;
  }
}
