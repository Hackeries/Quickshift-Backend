import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AppException } from '../../common/errors/app-exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { AuditService } from '../../audit/audit.service';
import { ServiceCityEntity } from '../entities/service-city.entity';
import { CreateServiceCityDto, UpdateServiceCityDto } from '../dto/service-city.dto';

@Injectable()
export class ServiceCityService {
  constructor(
    @InjectRepository(ServiceCityEntity) private readonly repo: Repository<ServiceCityEntity>,
    private readonly audit: AuditService,
  ) {}

  list(opts: { includeInactive?: boolean } = {}) {
    return this.repo.find({
      where: opts.includeInactive ? {} : { isActive: true },
      order: { name: 'ASC' },
    });
  }

  async getByIdOrThrow(id: string): Promise<ServiceCityEntity> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row)
      throw new AppException(ErrorCode.SERVICE_CITY_NOT_FOUND, {
        message: 'Service city not found.',
      });
    return row;
  }

  async create(dto: CreateServiceCityDto): Promise<ServiceCityEntity> {
    const row = this.repo.create({
      name: dto.name,
      state: dto.state,
      centerLat: String(dto.centerLat),
      centerLng: String(dto.centerLng),
      geofenceRadiusKm: String(dto.geofenceRadiusKm),
      isActive: dto.isActive ?? true,
    });
    const saved = await this.repo.save(row);
    await this.audit.log({
      action: 'catalog.service_city.create',
      entityType: 'service_city',
      entityId: saved.id,
      after: { name: saved.name },
    });
    return saved;
  }

  async update(id: string, dto: UpdateServiceCityDto): Promise<ServiceCityEntity> {
    const row = await this.getByIdOrThrow(id);
    if (dto.name !== undefined) row.name = dto.name;
    if (dto.state !== undefined) row.state = dto.state;
    if (dto.centerLat !== undefined) row.centerLat = String(dto.centerLat);
    if (dto.centerLng !== undefined) row.centerLng = String(dto.centerLng);
    if (dto.geofenceRadiusKm !== undefined) row.geofenceRadiusKm = String(dto.geofenceRadiusKm);
    if (dto.isActive !== undefined) row.isActive = dto.isActive;
    const saved = await this.repo.save(row);
    await this.audit.log({
      action: 'catalog.service_city.update',
      entityType: 'service_city',
      entityId: saved.id,
      after: { name: saved.name },
    });
    return saved;
  }

  async deactivate(id: string): Promise<ServiceCityEntity> {
    const row = await this.getByIdOrThrow(id);
    row.isActive = false;
    const saved = await this.repo.save(row);
    await this.audit.log({
      action: 'catalog.service_city.deactivate',
      entityType: 'service_city',
      entityId: saved.id,
    });
    return saved;
  }
}
