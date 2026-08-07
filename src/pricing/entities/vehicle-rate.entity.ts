import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../common/database/base.entity';

/**
 * Per-vehicle rate card within a pricing version (§4.1). EVERY value defaults to 0 — the
 * platform cannot quote a vehicle until a Super Admin publishes real numbers
 * (RATES_NOT_CONFIGURED). Includes the weight-surcharge knobs that the previous build
 * defined but never applied (audit M2): weight_surcharge_per_tonne + free_weight_baseline_kg.
 */
@Entity({ name: 'vehicle_rates' })
@Index('uq_vehicle_rates_version_vehicle', ['pricingVersionId', 'vehicleTypeCode'], {
  unique: true,
})
export class VehicleRateEntity extends BaseEntity {
  @Index('ix_vehicle_rates_version')
  @Column({ name: 'pricing_version_id', type: 'uuid' })
  pricingVersionId!: string;

  @Column({ name: 'vehicle_type_code', type: 'varchar', length: 64 })
  vehicleTypeCode!: string;

  @Column({ name: 'base_fare', type: 'numeric', precision: 12, scale: 2, default: 0 })
  baseFare!: string;

  @Column({ name: 'included_km', type: 'numeric', precision: 8, scale: 2, default: 0 })
  includedKm!: string;

  /** Slabs over BILLABLE (post-included) km: [{ uptoKm: number|null, perKm: number }]. */
  @Column({ name: 'per_km_slabs', type: 'jsonb', default: () => "'[]'" })
  perKmSlabs!: Array<{ uptoKm: number | null; perKm: number }>;

  @Column({ name: 'minimum_fare', type: 'numeric', precision: 12, scale: 2, default: 0 })
  minimumFare!: string;

  @Column({
    name: 'weight_surcharge_per_tonne',
    type: 'numeric',
    precision: 12,
    scale: 2,
    default: 0,
  })
  weightSurchargePerTonne!: string;

  @Column({ name: 'free_weight_baseline_kg', type: 'numeric', precision: 12, scale: 2, default: 0 })
  freeWeightBaselineKg!: string;

  @Column({
    name: 'loading_unloading_per_labour',
    type: 'numeric',
    precision: 12,
    scale: 2,
    default: 0,
  })
  loadingUnloadingPerLabour!: string;

  @Column({ name: 'free_waiting_minutes', type: 'int', default: 0 })
  freeWaitingMinutes!: number;

  @Column({ name: 'waiting_per_minute', type: 'numeric', precision: 12, scale: 2, default: 0 })
  waitingPerMinute!: string;

  @Column({ name: 'night_surcharge_pct', type: 'numeric', precision: 5, scale: 2, default: 0 })
  nightSurchargePct!: string;

  @Column({ name: 'additional_stop_charge', type: 'numeric', precision: 12, scale: 2, default: 0 })
  additionalStopCharge!: string;

  @Column({ name: 'gst_pct', type: 'numeric', precision: 5, scale: 2, default: 0 })
  gstPct!: string;
}
