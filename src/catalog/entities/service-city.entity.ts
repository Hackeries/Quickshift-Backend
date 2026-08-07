import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../common/database/base.entity';

/**
 * A serviceable city with a geofence (§3). Plain lat/lng + radius for now; a PostGIS
 * geography column joins in M7 when dispatch needs spatial queries.
 */
@Entity({ name: 'service_cities' })
export class ServiceCityEntity extends BaseEntity {
  @Column({ type: 'varchar', length: 128 })
  name!: string;

  @Column({ type: 'varchar', length: 128 })
  state!: string;

  @Column({ name: 'center_lat', type: 'numeric', precision: 9, scale: 6 })
  centerLat!: string;

  @Column({ name: 'center_lng', type: 'numeric', precision: 9, scale: 6 })
  centerLng!: string;

  @Column({ name: 'geofence_radius_km', type: 'numeric', precision: 6, scale: 2 })
  geofenceRadiusKm!: string;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive!: boolean;
}
