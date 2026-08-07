import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AppException } from '../../common/errors/app-exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { BookingEntity } from '../../booking/entities/booking.entity';
import { MaterialEntity } from '../../catalog/entities/material.entity';
import { CompanySettingsService } from '../../catalog/services/company-settings.service';
import { EwayBillEntity } from '../entities/eway-bill.entity';
import { EwayBillSource, EwayBillStatus } from '../compliance.enums';
import { assessEway, ewayValidUntil } from './compliance.util';

export interface ComplianceStatus {
  miningPermitRequired: boolean;
  miningPermitPresent: boolean;
  eway: {
    required: boolean;
    isInterstate: boolean;
    status: EwayBillStatus;
    ewbNumber: string | null;
  };
  dispatchBlocked: boolean;
  blockReasons: string[];
}

/**
 * Regulatory gate for a booking: mining/transit permit for regulated materials and e-way bill
 * for goods over the threshold. Enforced BEFORE goods move (at dispatch), matching how
 * intercity carriers require documents up front.
 */
@Injectable()
export class ComplianceService {
  constructor(
    @InjectRepository(BookingEntity) private readonly bookings: Repository<BookingEntity>,
    @InjectRepository(MaterialEntity) private readonly materials: Repository<MaterialEntity>,
    @InjectRepository(EwayBillEntity) private readonly ewayBills: Repository<EwayBillEntity>,
    private readonly companySettings: CompanySettingsService,
  ) {}

  private async material(materialId: string): Promise<MaterialEntity | null> {
    return this.materials.findOne({ where: { id: materialId } });
  }

  /** Assess + upsert the e-way requirement for a booking. Returns the record. */
  async assessAndRecordEway(booking: BookingEntity): Promise<EwayBillEntity> {
    const settings = await this.companySettings.get();
    const threshold = Number(settings.ewayThreshold);
    const assessment = assessEway(
      Number(booking.declaredGoodsValue),
      booking.pickupState,
      booking.dropState,
      threshold,
    );

    let row = await this.ewayBills.findOne({ where: { bookingId: booking.id } });
    if (!row) row = this.ewayBills.create({ bookingId: booking.id });
    row.isInterstate = assessment.isInterstate;
    row.goodsValue = String(assessment.goodsValue);
    row.thresholdApplied = String(threshold);
    // Preserve an existing number/status; otherwise set pending/not_required.
    if (!row.ewbNumber) {
      row.status = assessment.required ? EwayBillStatus.PENDING : EwayBillStatus.NOT_REQUIRED;
    }
    return this.ewayBills.save(row);
  }

  /** Record an e-way bill number (consignor-provided, or platform-generated via integration). */
  async recordEwayNumber(
    booking: BookingEntity,
    ewbNumber: string,
    source: EwayBillSource,
    distanceKm: number,
  ): Promise<EwayBillEntity> {
    const settings = await this.companySettings.get();
    const row = await this.assessAndRecordEway(booking);
    row.ewbNumber = ewbNumber.trim();
    row.source = source;
    row.status = EwayBillStatus.ACTIVE;
    row.validUntil = ewayValidUntil(distanceKm, settings.ewayValidityKmPerDay);
    return this.ewayBills.save(row);
  }

  getEway(bookingId: string): Promise<EwayBillEntity | null> {
    return this.ewayBills.findOne({ where: { bookingId } });
  }

  /** Record the mining/transit permit on a booking. */
  async recordPermit(
    booking: BookingEntity,
    permitNumber: string,
    permitDocKey?: string,
  ): Promise<BookingEntity> {
    booking.miningPermitNumber = permitNumber.trim();
    booking.miningPermitDocKey = permitDocKey ?? booking.miningPermitDocKey ?? null;
    return this.bookings.save(booking);
  }

  /** Full compliance snapshot for a booking, including whether dispatch is blocked and why. */
  async status(booking: BookingEntity): Promise<ComplianceStatus> {
    const material = await this.material(booking.materialId);
    const miningPermitRequired = Boolean(material?.requiresMiningPermit);
    const miningPermitPresent = Boolean(booking.miningPermitNumber);

    const eway = await this.assessAndRecordEway(booking);
    const ewayRequired = eway.status !== EwayBillStatus.NOT_REQUIRED;
    const ewayPresent = Boolean(eway.ewbNumber);

    const blockReasons: string[] = [];
    if (miningPermitRequired && !miningPermitPresent) {
      blockReasons.push('A mining/transit permit is required for this material before dispatch.');
    }
    if (ewayRequired && !ewayPresent) {
      blockReasons.push('An e-way bill is required (goods value ≥ threshold) before dispatch.');
    }

    return {
      miningPermitRequired,
      miningPermitPresent,
      eway: {
        required: ewayRequired,
        isInterstate: eway.isInterstate,
        status: eway.status,
        ewbNumber: eway.ewbNumber,
      },
      dispatchBlocked: blockReasons.length > 0,
      blockReasons,
    };
  }

  /** Throws if the booking cannot legally be dispatched. Called by the driver dispatch path. */
  async assertDispatchAllowed(booking: BookingEntity): Promise<void> {
    const material = await this.material(booking.materialId);
    if (material?.requiresMiningPermit && !booking.miningPermitNumber) {
      throw new AppException(ErrorCode.MINING_PERMIT_REQUIRED, {
        message: 'A mining/transit permit must be recorded before this booking can be dispatched.',
      });
    }
    const eway = await this.assessAndRecordEway(booking);
    if (eway.status !== EwayBillStatus.NOT_REQUIRED && !eway.ewbNumber) {
      throw new AppException(ErrorCode.EWAY_BILL_REQUIRED, {
        message: 'An e-way bill must be recorded before this booking can be dispatched.',
        details: { goodsValue: eway.goodsValue, threshold: eway.thresholdApplied },
      });
    }
  }
}
