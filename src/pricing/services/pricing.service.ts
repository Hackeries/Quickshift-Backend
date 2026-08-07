import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Not, Repository } from 'typeorm';
import { AppException } from '../../common/errors/app-exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { AuditService } from '../../audit/audit.service';
import { PricingVersionStatus } from '../pricing.enums';
import { PricingVersionEntity } from '../entities/pricing-version.entity';
import { VehicleRateEntity } from '../entities/vehicle-rate.entity';
import { FareRate } from './fare-engine.service';
import { UpsertVehicleRateDto } from '../dto/vehicle-rate.dto';

@Injectable()
export class PricingService {
  constructor(
    @InjectRepository(PricingVersionEntity)
    private readonly versions: Repository<PricingVersionEntity>,
    @InjectRepository(VehicleRateEntity) private readonly rates: Repository<VehicleRateEntity>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
  ) {}

  listVersions() {
    return this.versions.find({ order: { versionNumber: 'DESC' } });
  }

  async getVersionOrThrow(id: string): Promise<PricingVersionEntity> {
    const v = await this.versions.findOne({ where: { id } });
    if (!v)
      throw new AppException(ErrorCode.PRICING_VERSION_NOT_FOUND, {
        message: 'Pricing version not found.',
      });
    return v;
  }

  async getVersionWithRates(id: string) {
    const version = await this.getVersionOrThrow(id);
    const rates = await this.rates.find({ where: { pricingVersionId: id } });
    return { version, rates };
  }

  async createDraft(notes?: string): Promise<PricingVersionEntity> {
    const max = await this.versions
      .createQueryBuilder('v')
      .select('MAX(v.version_number)', 'max')
      .getRawOne<{ max: string | null }>();
    const nextNumber = (max?.max ? parseInt(max.max, 10) : 0) + 1;

    const draft = this.versions.create({
      versionNumber: nextNumber,
      status: PricingVersionStatus.DRAFT,
      notes: notes ?? null,
    });
    const saved = await this.versions.save(draft);
    await this.audit.log({
      action: 'pricing.version.create_draft',
      entityType: 'pricing_version',
      entityId: saved.id,
      after: { versionNumber: saved.versionNumber },
    });
    return saved;
  }

  /** Upsert the rate cards on a DRAFT version. Published versions are immutable. */
  async upsertRates(
    versionId: string,
    rateDtos: UpsertVehicleRateDto[],
  ): Promise<VehicleRateEntity[]> {
    const version = await this.getVersionOrThrow(versionId);
    if (version.status !== PricingVersionStatus.DRAFT) {
      throw new AppException(ErrorCode.PRICING_VERSION_IMMUTABLE, {
        message: 'Only a draft pricing version can be edited. Create a new draft to change rates.',
      });
    }

    const result: VehicleRateEntity[] = [];
    for (const dto of rateDtos) {
      let row = await this.rates.findOne({
        where: { pricingVersionId: versionId, vehicleTypeCode: dto.vehicleTypeCode },
      });
      const values: Partial<VehicleRateEntity> = {
        pricingVersionId: versionId,
        vehicleTypeCode: dto.vehicleTypeCode,
        baseFare: String(dto.baseFare ?? 0),
        includedKm: String(dto.includedKm ?? 0),
        perKmSlabs: dto.perKmSlabs ?? [],
        minimumFare: String(dto.minimumFare ?? 0),
        weightSurchargePerTonne: String(dto.weightSurchargePerTonne ?? 0),
        freeWeightBaselineKg: String(dto.freeWeightBaselineKg ?? 0),
        loadingUnloadingPerLabour: String(dto.loadingUnloadingPerLabour ?? 0),
        freeWaitingMinutes: dto.freeWaitingMinutes ?? 0,
        waitingPerMinute: String(dto.waitingPerMinute ?? 0),
        nightSurchargePct: String(dto.nightSurchargePct ?? 0),
        additionalStopCharge: String(dto.additionalStopCharge ?? 0),
        gstPct: String(dto.gstPct ?? 0),
      };
      row = row ? this.rates.merge(row, values) : this.rates.create(values);
      result.push(await this.rates.save(row));
    }
    await this.audit.log({
      action: 'pricing.version.upsert_rates',
      entityType: 'pricing_version',
      entityId: versionId,
      after: { vehicles: rateDtos.map((r) => r.vehicleTypeCode) },
    });
    return result;
  }

  /** Publish a draft: freeze it, archive the previously-published version. Transactional. */
  async publish(versionId: string, actorId?: string): Promise<PricingVersionEntity> {
    return this.dataSource.transaction(async (manager) => {
      const versionsRepo = manager.getRepository(PricingVersionEntity);
      const version = await versionsRepo.findOne({ where: { id: versionId } });
      if (!version)
        throw new AppException(ErrorCode.PRICING_VERSION_NOT_FOUND, {
          message: 'Pricing version not found.',
        });
      if (version.status !== PricingVersionStatus.DRAFT) {
        throw new AppException(ErrorCode.PRICING_VERSION_IMMUTABLE, {
          message: 'Only a draft can be published.',
        });
      }
      // Archive any currently-published version.
      await versionsRepo.update(
        { status: PricingVersionStatus.PUBLISHED },
        { status: PricingVersionStatus.ARCHIVED },
      );
      version.status = PricingVersionStatus.PUBLISHED;
      version.publishedAt = new Date();
      version.publishedBy = actorId ?? null;
      const saved = await versionsRepo.save(version);
      await this.audit.log({
        action: 'pricing.version.publish',
        entityType: 'pricing_version',
        entityId: saved.id,
        after: { versionNumber: saved.versionNumber },
      });
      return saved;
    });
  }

  async activePublishedVersion(): Promise<PricingVersionEntity | null> {
    return this.versions.findOne({
      where: { status: PricingVersionStatus.PUBLISHED, id: Not('') },
    });
  }

  /**
   * Resolve the numeric rate card for a vehicle from the active published version, or throw
   * RATES_NOT_CONFIGURED — the fail-closed guard: the platform never guesses a price.
   */
  async resolveActiveRate(
    vehicleTypeCode: string,
  ): Promise<{ version: PricingVersionEntity; rate: FareRate }> {
    const version = await this.versions.findOne({
      where: { status: PricingVersionStatus.PUBLISHED },
    });
    if (!version) {
      throw new AppException(ErrorCode.RATES_NOT_CONFIGURED, {
        message: 'No published pricing version. A Super Admin must publish pricing before quoting.',
      });
    }
    const row = await this.rates.findOne({
      where: { pricingVersionId: version.id, vehicleTypeCode },
    });
    if (!row) {
      throw new AppException(ErrorCode.RATES_NOT_CONFIGURED, {
        message: `No rate configured for vehicle type "${vehicleTypeCode}" in the active pricing version.`,
        details: { vehicleTypeCode },
      });
    }
    return { version, rate: this.toFareRate(row) };
  }

  private toFareRate(r: VehicleRateEntity): FareRate {
    return {
      baseFare: Number(r.baseFare),
      includedKm: Number(r.includedKm),
      perKmSlabs: (r.perKmSlabs ?? []).map((s) => ({ uptoKm: s.uptoKm, perKm: Number(s.perKm) })),
      minimumFare: Number(r.minimumFare),
      weightSurchargePerTonne: Number(r.weightSurchargePerTonne),
      freeWeightBaselineKg: Number(r.freeWeightBaselineKg),
      loadingUnloadingPerLabour: Number(r.loadingUnloadingPerLabour),
      freeWaitingMinutes: r.freeWaitingMinutes,
      waitingPerMinute: Number(r.waitingPerMinute),
      nightSurchargePct: Number(r.nightSurchargePct),
      additionalStopCharge: Number(r.additionalStopCharge),
      gstPct: Number(r.gstPct),
    };
  }
}
