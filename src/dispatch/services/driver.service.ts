import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AppException } from '../../common/errors/app-exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { DriverProfileEntity } from '../entities/driver-profile.entity';
import { DriverAvailability } from '../dispatch.enums';
import { UpsertDriverProfileDto } from '../dto/driver-profile.dto';
import { UpdateDriverLocationDto } from '../dto/driver-location.dto';

export interface NearestDriverRow {
  driverId: string;
  userId: string;
  distanceMeters: number;
}

@Injectable()
export class DriverService {
  constructor(
    @InjectRepository(DriverProfileEntity)
    private readonly drivers: Repository<DriverProfileEntity>,
  ) {}

  async getByUserId(userId: string): Promise<DriverProfileEntity> {
    const d = await this.drivers.findOne({ where: { userId } });
    if (!d)
      throw new AppException(ErrorCode.DRIVER_PROFILE_NOT_FOUND, {
        message: 'Driver profile not found.',
      });
    return d;
  }

  async findByUserId(userId: string): Promise<DriverProfileEntity | null> {
    return this.drivers.findOne({ where: { userId } });
  }

  /** Create or update the calling driver's profile. */
  async upsert(userId: string, dto: UpsertDriverProfileDto): Promise<DriverProfileEntity> {
    let d = await this.drivers.findOne({ where: { userId } });
    if (!d) d = this.drivers.create({ userId, availability: DriverAvailability.OFFLINE });
    if (dto.displayName !== undefined) d.displayName = dto.displayName;
    if (dto.vehicleTypeCode !== undefined) d.vehicleTypeCode = dto.vehicleTypeCode;
    return this.drivers.save(d);
  }

  async setAvailability(
    userId: string,
    availability: DriverAvailability,
  ): Promise<DriverProfileEntity> {
    const d = await this.getByUserId(userId);
    d.availability = availability;
    return this.drivers.save(d);
  }

  /** Persist the driver's location as a PostGIS geography point (raw SQL). */
  async updateLocation(userId: string, dto: UpdateDriverLocationDto): Promise<void> {
    const d = await this.getByUserId(userId);
    await this.drivers.query(
      `UPDATE driver_profiles
         SET last_location = ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography,
             last_location_at = now(),
             updated_at = now()
       WHERE id = $3`,
      [dto.lng, dto.lat, d.id],
    );
  }

  /**
   * Nearest AVAILABLE drivers operating the given vehicle type within radius, excluding a set
   * of already-tried driver ids. Uses PostGIS ST_DWithin (index-friendly) + ST_Distance for
   * ordering. Returns closest-first.
   */
  async findNearestAvailable(params: {
    lat: number;
    lng: number;
    vehicleTypeCode: string;
    radiusMeters: number;
    excludeDriverIds: string[];
    limit: number;
    requireVerified?: boolean;
  }): Promise<NearestDriverRow[]> {
    const { lat, lng, vehicleTypeCode, radiusMeters, excludeDriverIds, limit } = params;
    const requireVerified = params.requireVerified !== false; // secure by default
    const exclude =
      excludeDriverIds.length > 0 ? excludeDriverIds : ['00000000-0000-0000-0000-000000000000'];
    const verificationClause = requireVerified
      ? 'AND is_verified = true AND is_suspended = false'
      : '';
    const rows: Array<{ driver_id: string; user_id: string; distance_meters: string }> =
      await this.drivers.query(
        `SELECT id AS driver_id, user_id,
                ST_Distance(last_location, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography) AS distance_meters
           FROM driver_profiles
          WHERE availability = 'available'
            AND vehicle_type_code = $3
            AND last_location IS NOT NULL
            AND deleted_at IS NULL
            ${verificationClause}
            AND id <> ALL($4::uuid[])
            AND ST_DWithin(last_location, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography, $5)
          ORDER BY distance_meters ASC
          LIMIT $6`,
        [lng, lat, vehicleTypeCode, exclude, radiusMeters, limit],
      );
    return rows.map((r) => ({
      driverId: r.driver_id,
      userId: r.user_id,
      distanceMeters: Number(r.distance_meters),
    }));
  }
}
