import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../common/database/base.entity';

/** A vehicle in a driver's fleet. The active vehicle drives dispatch matching. */
@Entity({ name: 'driver_vehicles' })
export class DriverVehicleEntity extends BaseEntity {
  @Index('ix_driver_vehicles_driver', ['driverId'])
  @Column({ name: 'driver_id', type: 'uuid' })
  driverId!: string;

  @Column({ name: 'vehicle_type_code', type: 'varchar', length: 64 })
  vehicleTypeCode!: string;

  @Index('uq_driver_vehicles_registration', { unique: true })
  @Column({ name: 'registration_number', type: 'varchar', length: 32 })
  registrationNumber!: string;

  @Column({ type: 'varchar', length: 64, nullable: true })
  make!: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  model!: string | null;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive!: boolean;
}
