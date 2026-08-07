import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AppException } from '../../common/errors/app-exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { AuditService } from '../../audit/audit.service';
import { MaterialEntity } from '../entities/material.entity';
import { VehicleTypeEntity } from '../entities/vehicle-type.entity';
import { CreateMaterialDto, UpdateMaterialDto } from '../dto/material.dto';
import { CompatibilityService, CompatVehicle } from './compatibility.service';

@Injectable()
export class MaterialService {
  constructor(
    @InjectRepository(MaterialEntity) private readonly repo: Repository<MaterialEntity>,
    @InjectRepository(VehicleTypeEntity)
    private readonly vehicleRepo: Repository<VehicleTypeEntity>,
    private readonly compatibility: CompatibilityService,
    private readonly audit: AuditService,
  ) {}

  list(opts: { includeInactive?: boolean; categoryId?: string } = {}) {
    const where: Record<string, unknown> = opts.includeInactive ? {} : { isActive: true };
    if (opts.categoryId) where.categoryId = opts.categoryId;
    return this.repo.find({ where, order: { name: 'ASC' } });
  }

  async getByIdOrThrow(id: string): Promise<MaterialEntity> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row)
      throw new AppException(ErrorCode.MATERIAL_NOT_FOUND, { message: 'Material not found.' });
    return row;
  }

  async create(dto: CreateMaterialDto): Promise<MaterialEntity> {
    const exists = await this.repo.findOne({ where: { code: dto.code } });
    if (exists)
      throw new AppException(ErrorCode.CATALOG_CODE_TAKEN, {
        message: 'Material code already exists.',
      });

    const row = this.repo.create({
      code: dto.code,
      name: dto.name,
      categoryId: dto.categoryId,
      unit: dto.unit,
      typicalWeightKg: dto.typicalWeightKg != null ? String(dto.typicalWeightKg) : null,
      typicalVolumeCft: dto.typicalVolumeCft != null ? String(dto.typicalVolumeCft) : null,
      allowedVehicleTypeCodes: dto.allowedVehicleTypeCodes ?? [],
      needsWeatherproofing: dto.needsWeatherproofing ?? false,
      needsCraneLoad: dto.needsCraneLoad ?? false,
      oversized: dto.oversized ?? false,
      fragile: dto.fragile ?? false,
      isNonTrading: dto.isNonTrading ?? false,
      requiresMiningPermit: dto.requiresMiningPermit ?? false,
      isActive: dto.isActive ?? true,
    });
    const saved = await this.repo.save(row);
    await this.audit.log({
      action: 'catalog.material.create',
      entityType: 'material',
      entityId: saved.id,
      after: { code: saved.code, name: saved.name },
    });
    return saved;
  }

  async update(id: string, dto: UpdateMaterialDto): Promise<MaterialEntity> {
    const row = await this.getByIdOrThrow(id);
    if (dto.code !== undefined && dto.code !== row.code) {
      const clash = await this.repo.findOne({ where: { code: dto.code } });
      if (clash)
        throw new AppException(ErrorCode.CATALOG_CODE_TAKEN, {
          message: 'Material code already exists.',
        });
      row.code = dto.code;
    }
    if (dto.name !== undefined) row.name = dto.name;
    if (dto.categoryId !== undefined) row.categoryId = dto.categoryId;
    if (dto.unit !== undefined) row.unit = dto.unit;
    if (dto.typicalWeightKg !== undefined)
      row.typicalWeightKg = dto.typicalWeightKg != null ? String(dto.typicalWeightKg) : null;
    if (dto.typicalVolumeCft !== undefined)
      row.typicalVolumeCft = dto.typicalVolumeCft != null ? String(dto.typicalVolumeCft) : null;
    if (dto.allowedVehicleTypeCodes !== undefined)
      row.allowedVehicleTypeCodes = dto.allowedVehicleTypeCodes;
    if (dto.needsWeatherproofing !== undefined) row.needsWeatherproofing = dto.needsWeatherproofing;
    if (dto.needsCraneLoad !== undefined) row.needsCraneLoad = dto.needsCraneLoad;
    if (dto.oversized !== undefined) row.oversized = dto.oversized;
    if (dto.fragile !== undefined) row.fragile = dto.fragile;
    if (dto.isNonTrading !== undefined) row.isNonTrading = dto.isNonTrading;
    if (dto.requiresMiningPermit !== undefined) row.requiresMiningPermit = dto.requiresMiningPermit;
    if (dto.isActive !== undefined) row.isActive = dto.isActive;

    const saved = await this.repo.save(row);
    await this.audit.log({
      action: 'catalog.material.update',
      entityType: 'material',
      entityId: saved.id,
      after: { code: saved.code },
    });
    return saved;
  }

  async deactivate(id: string): Promise<MaterialEntity> {
    const row = await this.getByIdOrThrow(id);
    row.isActive = false;
    const saved = await this.repo.save(row);
    await this.audit.log({
      action: 'catalog.material.deactivate',
      entityType: 'material',
      entityId: saved.id,
    });
    return saved;
  }

  /** Compute the compatible vehicle set for a material (§4.2), smallest-capacity first. */
  async compatibleVehicles(materialId: string): Promise<VehicleTypeEntity[]> {
    const material = await this.getByIdOrThrow(materialId);
    const vehicles = await this.vehicleRepo.find({ where: { isActive: true } });

    const asCompat = (v: VehicleTypeEntity): CompatVehicle => ({
      code: v.code,
      capacityKg: v.capacityKg,
      hasCrane: v.hasCrane,
      isEnclosed: v.isEnclosed,
      isFlatbed: v.isFlatbed,
      maxLengthFt: v.maxLengthFt != null ? Number(v.maxLengthFt) : null,
    });

    const compatibleCodes = new Set(
      this.compatibility
        .compatibleVehicles(
          {
            allowedVehicleTypeCodes: material.allowedVehicleTypeCodes,
            needsCraneLoad: material.needsCraneLoad,
            needsWeatherproofing: material.needsWeatherproofing,
            oversized: material.oversized,
          },
          vehicles.map(asCompat),
        )
        .map((v) => v.code),
    );

    return vehicles
      .filter((v) => compatibleCodes.has(v.code))
      .sort((a, b) => a.capacityKg - b.capacityKg);
  }
}
