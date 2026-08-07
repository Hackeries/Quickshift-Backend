import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AppException } from '../../common/errors/app-exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { AuditService } from '../../audit/audit.service';
import { CommissionRuleEntity } from '../entities/commission-rule.entity';
import { UpsertCommissionRuleDto } from '../dto/commission-rule.dto';

@Injectable()
export class CommissionService {
  constructor(
    @InjectRepository(CommissionRuleEntity) private readonly repo: Repository<CommissionRuleEntity>,
    private readonly audit: AuditService,
  ) {}

  list() {
    return this.repo.find({ order: { categoryCode: 'ASC' } });
  }

  /** Commission % for a category, or throw if none configured (fail closed on money). */
  async resolvePct(categoryCode: string): Promise<number> {
    const rule = await this.repo.findOne({ where: { categoryCode, isActive: true } });
    if (!rule) {
      throw new AppException(ErrorCode.COMMISSION_NOT_CONFIGURED, {
        message: `No commission rule configured for category "${categoryCode}".`,
        details: { categoryCode },
      });
    }
    return Number(rule.commissionPct);
  }

  async upsert(dto: UpsertCommissionRuleDto): Promise<CommissionRuleEntity> {
    let row = await this.repo.findOne({ where: { categoryCode: dto.categoryCode } });
    const before = row ? { commissionPct: row.commissionPct, isActive: row.isActive } : null;
    if (row) {
      row.commissionPct = String(dto.commissionPct);
      if (dto.isActive !== undefined) row.isActive = dto.isActive;
    } else {
      row = this.repo.create({
        categoryCode: dto.categoryCode,
        commissionPct: String(dto.commissionPct),
        isActive: dto.isActive ?? true,
      });
    }
    const saved = await this.repo.save(row);
    await this.audit.log({
      action: 'pricing.commission.upsert',
      entityType: 'commission_rule',
      entityId: saved.id,
      before: before ?? undefined,
      after: {
        categoryCode: saved.categoryCode,
        commissionPct: saved.commissionPct,
        isActive: saved.isActive,
      },
    });
    return saved;
  }
}
