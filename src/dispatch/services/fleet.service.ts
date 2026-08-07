import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AppException } from '../../common/errors/app-exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { DriverVehicleEntity } from '../entities/driver-vehicle.entity';
import { DriverService } from './driver.service';
import { UpsertVehicleDto } from '../dto/vehicle.dto';

/** Driver fleet management — a driver's own vehicles, scoped to them. */
@Injectable()
export class FleetService {
  constructor(
    @InjectRepository(DriverVehicleEntity)
    private readonly vehicles: Repository<DriverVehicleEntity>,
    private readonly drivers: DriverService,
  ) {}

  async list(userId: string): Promise<DriverVehicleEntity[]> {
    const driver = await this.drivers.getByUserId(userId);
    return this.vehicles.find({ where: { driverId: driver.id }, order: { createdAt: 'DESC' } });
  }

  async add(userId: string, dto: UpsertVehicleDto): Promise<DriverVehicleEntity> {
    const driver = await this.drivers.getByUserId(userId);
    return this.vehicles.save(
      this.vehicles.create({
        driverId: driver.id,
        vehicleTypeCode: dto.vehicleTypeCode,
        registrationNumber: dto.registrationNumber.trim().toUpperCase(),
        make: dto.make ?? null,
        model: dto.model ?? null,
        isActive: dto.isActive ?? true,
      }),
    );
  }

  async update(
    userId: string,
    id: string,
    dto: Partial<UpsertVehicleDto>,
  ): Promise<DriverVehicleEntity> {
    const driver = await this.drivers.getByUserId(userId);
    const v = await this.vehicles.findOne({ where: { id } });
    if (!v || v.driverId !== driver.id) {
      throw new AppException(ErrorCode.VEHICLE_NOT_FOUND, { message: 'Vehicle not found.' });
    }
    if (dto.vehicleTypeCode !== undefined) v.vehicleTypeCode = dto.vehicleTypeCode;
    if (dto.make !== undefined) v.make = dto.make ?? null;
    if (dto.model !== undefined) v.model = dto.model ?? null;
    if (dto.isActive !== undefined) v.isActive = dto.isActive;
    return this.vehicles.save(v);
  }

  async remove(userId: string, id: string): Promise<{ deleted: true }> {
    const driver = await this.drivers.getByUserId(userId);
    const v = await this.vehicles.findOne({ where: { id } });
    if (!v || v.driverId !== driver.id) {
      throw new AppException(ErrorCode.VEHICLE_NOT_FOUND, { message: 'Vehicle not found.' });
    }
    await this.vehicles.softRemove(v);
    return { deleted: true };
  }
}
