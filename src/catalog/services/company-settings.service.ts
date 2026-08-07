import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditService } from '../../audit/audit.service';
import { CompanySettingsEntity } from '../entities/company-settings.entity';
import { UpdateCompanySettingsDto } from '../dto/company-settings.dto';

/** Single-row company legal settings for invoicing (§7.2). */
@Injectable()
export class CompanySettingsService {
  constructor(
    @InjectRepository(CompanySettingsEntity)
    private readonly repo: Repository<CompanySettingsEntity>,
    private readonly audit: AuditService,
  ) {}

  /** Returns the single settings row, creating an empty one on first access. */
  async get(): Promise<CompanySettingsEntity> {
    let row = await this.repo.findOne({ where: { singletonGuard: true } });
    if (!row) {
      row = await this.repo.save(this.repo.create({ singletonGuard: true }));
    }
    return row;
  }

  async update(dto: UpdateCompanySettingsDto): Promise<CompanySettingsEntity> {
    const row = await this.get();
    if (dto.legalName !== undefined) row.legalName = dto.legalName ?? null;
    if (dto.address !== undefined) row.address = dto.address ?? null;
    if (dto.gstin !== undefined) row.gstin = dto.gstin ?? null;
    if (dto.pan !== undefined) row.pan = dto.pan ?? null;
    if (dto.cin !== undefined) row.cin = dto.cin ?? null;
    if (dto.invoicePrefix !== undefined) row.invoicePrefix = dto.invoicePrefix ?? null;
    if (dto.supportPhone !== undefined) row.supportPhone = dto.supportPhone ?? null;
    if (dto.supportEmail !== undefined) row.supportEmail = dto.supportEmail ?? null;
    if (dto.tdsRatePct !== undefined) row.tdsRatePct = String(dto.tdsRatePct);
    if (dto.pickupOtpRequired !== undefined) row.pickupOtpRequired = dto.pickupOtpRequired;
    if (dto.otpMaxAttempts !== undefined) row.otpMaxAttempts = dto.otpMaxAttempts;
    if (dto.cancellationFreeWindowSeconds !== undefined)
      row.cancellationFreeWindowSeconds = dto.cancellationFreeWindowSeconds;
    if (dto.cancelAssignedFee !== undefined) row.cancelAssignedFee = String(dto.cancelAssignedFee);
    if (dto.cancelAssignedFeePct !== undefined)
      row.cancelAssignedFeePct = String(dto.cancelAssignedFeePct);
    if (dto.cancelDispatchedFee !== undefined)
      row.cancelDispatchedFee = String(dto.cancelDispatchedFee);
    if (dto.cancelDispatchedFeePct !== undefined)
      row.cancelDispatchedFeePct = String(dto.cancelDispatchedFeePct);
    const saved = await this.repo.save(row);
    await this.audit.log({
      action: 'catalog.company_settings.update',
      entityType: 'company_settings',
      entityId: saved.id,
    });
    return saved;
  }
}
