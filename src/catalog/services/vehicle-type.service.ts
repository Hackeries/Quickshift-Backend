import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AppException } from '../../common/errors/app-exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { AuditService } from '../../audit/audit.service';
import { VehicleTypeEntity } from '../entities/vehicle-type.entity';
import { CreateVehicleTypeDto, UpdateVehicleTypeDto } from '../dto/vehicle-type.dto';

@Injectable()
export class VehicleTypeService {
  constructor(
    @InjectRepository(VehicleTypeEntity) private readonly repo: Repository<VehicleTypeEntity>,
    private readonly audit: AuditService,
  ) {}

  list(opts: { includeInactive?: boolean } = {}) {
    const where = opts.includeInactive ? {} : { isActive: true };
    return this.repo.find({ where, order: { sortOrder: 'ASC', name: 'ASC' } });
  }

  async getByIdOrThrow(id: string): Promise<VehicleTypeEntity> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row)
      throw new AppException(ErrorCode.VEHICLE_TYPE_NOT_FOUND, {
        message: 'Vehicle type not found.',
      });
    return row;
  }

  async create(dto: CreateVehicleTypeDto): Promise<VehicleTypeEntity> {
    const exists = await this.repo.findOne({ where: { code: dto.code } });
    if (exists)
      throw new AppException(ErrorCode.CATALOG_CODE_TAKEN, {
        message: 'Vehicle type code already exists.',
      });

    const row = this.repo.create({
      code: dto.code,
      name: dto.name,
      capacityKg: dto.capacityKg,
      bodyType: dto.bodyType,
      hasCrane: dto.hasCrane ?? false,
      isEnclosed: dto.isEnclosed ?? false,
      isFlatbed: dto.isFlatbed ?? false,
      maxLengthFt: dto.maxLengthFt != null ? String(dto.maxLengthFt) : null,
      maxWidthFt: dto.maxWidthFt != null ? String(dto.maxWidthFt) : null,
      maxHeightFt: dto.maxHeightFt != null ? String(dto.maxHeightFt) : null,
      description: dto.description ?? null,
      sortOrder: dto.sortOrder ?? 0,
      isActive: dto.isActive ?? true,
    });
    const saved = await this.repo.save(row);
    await this.audit.log({
      action: 'catalog.vehicle_type.create',
      entityType: 'vehicle_type',
      entityId: saved.id,
      after: { code: saved.code, name: saved.name },
    });
    return saved;
  }

  async update(id: string, dto: UpdateVehicleTypeDto): Promise<VehicleTypeEntity> {
    const row = await this.getByIdOrThrow(id);
    const before = { ...row };

    if (dto.code !== undefined && dto.code !== row.code) {
      const clash = await this.repo.findOne({ where: { code: dto.code } });
      if (clash)
        throw new AppException(ErrorCode.CATALOG_CODE_TAKEN, {
          message: 'Vehicle type code already exists.',
        });
      row.code = dto.code;
    }
    if (dto.name !== undefined) row.name = dto.name;
    if (dto.capacityKg !== undefined) row.capacityKg = dto.capacityKg;
    if (dto.bodyType !== undefined) row.bodyType = dto.bodyType;
    if (dto.hasCrane !== undefined) row.hasCrane = dto.hasCrane;
    if (dto.isEnclosed !== undefined) row.isEnclosed = dto.isEnclosed;
    if (dto.isFlatbed !== undefined) row.isFlatbed = dto.isFlatbed;
    if (dto.maxLengthFt !== undefined)
      row.maxLengthFt = dto.maxLengthFt != null ? String(dto.maxLengthFt) : null;
    if (dto.maxWidthFt !== undefined)
      row.maxWidthFt = dto.maxWidthFt != null ? String(dto.maxWidthFt) : null;
    if (dto.maxHeightFt !== undefined)
      row.maxHeightFt = dto.maxHeightFt != null ? String(dto.maxHeightFt) : null;
    if (dto.description !== undefined) row.description = dto.description ?? null;
    if (dto.sortOrder !== undefined) row.sortOrder = dto.sortOrder;
    if (dto.isActive !== undefined) row.isActive = dto.isActive;

    const saved = await this.repo.save(row);
    await this.audit.log({
      action: 'catalog.vehicle_type.update',
      entityType: 'vehicle_type',
      entityId: saved.id,
      before: { code: before.code, capacityKg: before.capacityKg, isActive: before.isActive },
      after: { code: saved.code, capacityKg: saved.capacityKg, isActive: saved.isActive },
    });
    return saved;
  }

  /** Deactivate (never hard-delete — historical bookings must keep valid references). */
  async deactivate(id: string): Promise<VehicleTypeEntity> {
    const row = await this.getByIdOrThrow(id);
    row.isActive = false;
    const saved = await this.repo.save(row);
    await this.audit.log({
      action: 'catalog.vehicle_type.deactivate',
      entityType: 'vehicle_type',
      entityId: saved.id,
    });
    return saved;
  }
}
