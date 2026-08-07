import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThanOrEqual, Repository } from 'typeorm';
import { AppException } from '../../common/errors/app-exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { AuditService } from '../../audit/audit.service';
import { KycDocumentTypeEntity } from '../../catalog/entities/kyc-document-type.entity';
import { DriverProfileEntity } from '../../dispatch/entities/driver-profile.entity';
import { DriverAvailability } from '../../dispatch/dispatch.enums';
import { DriverService } from '../../dispatch/services/driver.service';
import { DriverKycDocumentEntity } from '../entities/driver-kyc-document.entity';
import { KycDocumentStatus } from '../kyc.enums';
import { isDriverVerified, isExpired } from './kyc.util';
import { SubmitKycDto } from '../dto/submit-kyc.dto';
import { ReviewKycDto } from '../dto/review-kyc.dto';

@Injectable()
export class KycService {
  private readonly logger = new Logger(KycService.name);

  constructor(
    @InjectRepository(DriverKycDocumentEntity)
    private readonly docs: Repository<DriverKycDocumentEntity>,
    @InjectRepository(KycDocumentTypeEntity)
    private readonly docTypes: Repository<KycDocumentTypeEntity>,
    @InjectRepository(DriverProfileEntity)
    private readonly profiles: Repository<DriverProfileEntity>,
    private readonly drivers: DriverService,
    private readonly audit: AuditService,
  ) {}

  /** Driver submits (or resubmits) a document of a known type. */
  async submit(userId: string, dto: SubmitKycDto): Promise<DriverKycDocumentEntity> {
    const driver = await this.drivers.getByUserId(userId);
    const type = await this.docTypes.findOne({
      where: { code: dto.documentTypeCode, isActive: true },
    });
    if (!type) {
      throw new AppException(ErrorCode.KYC_DOCUMENT_TYPE_UNKNOWN, {
        message: 'Unknown or inactive document type.',
      });
    }
    if (type.requiresExpiry && !dto.expiresAt) {
      throw new AppException(ErrorCode.KYC_EXPIRY_REQUIRED, {
        message: `${type.name} requires an expiry date.`,
      });
    }

    let doc = await this.docs.findOne({
      where: { driverId: driver.id, documentTypeCode: dto.documentTypeCode },
    });
    if (!doc)
      doc = this.docs.create({ driverId: driver.id, documentTypeCode: dto.documentTypeCode });
    doc.documentNumber = dto.documentNumber ?? null;
    doc.docKey = dto.docKey ?? null;
    doc.issuedAt = dto.issuedAt ? new Date(dto.issuedAt) : null;
    doc.expiresAt = dto.expiresAt ? new Date(dto.expiresAt) : null;
    doc.status = KycDocumentStatus.PENDING;
    doc.reviewerId = null;
    doc.reviewNotes = null;
    doc.verifiedAt = null;
    const saved = await this.docs.save(doc);
    // Resubmitting an expired/rejected doc means the driver may no longer be fully verified.
    await this.recomputeVerification(driver.id);
    return saved;
  }

  listForDriver(userId: string) {
    return this.drivers
      .getByUserId(userId)
      .then((d) => this.docs.find({ where: { driverId: d.id }, order: { createdAt: 'DESC' } }));
  }

  listPending(): Promise<DriverKycDocumentEntity[]> {
    return this.docs.find({
      where: { status: KycDocumentStatus.PENDING },
      order: { createdAt: 'ASC' },
      take: 200,
    });
  }

  listForDriverId(driverId: string): Promise<DriverKycDocumentEntity[]> {
    return this.docs.find({ where: { driverId }, order: { createdAt: 'DESC' } });
  }

  /** Admin verifies or rejects a submitted document, then the driver's status is recomputed. */
  async review(
    id: string,
    reviewerId: string,
    dto: ReviewKycDto,
  ): Promise<DriverKycDocumentEntity> {
    const doc = await this.docs.findOne({ where: { id } });
    if (!doc)
      throw new AppException(ErrorCode.KYC_DOCUMENT_NOT_FOUND, { message: 'Document not found.' });
    if (doc.status !== KycDocumentStatus.PENDING) {
      throw new AppException(ErrorCode.KYC_INVALID_STATE, {
        message: `Document is "${doc.status}", not pending.`,
      });
    }
    doc.reviewerId = reviewerId;
    doc.reviewNotes = dto.notes ?? null;
    if (dto.approve) {
      doc.status = KycDocumentStatus.VERIFIED;
      doc.verifiedAt = new Date();
    } else {
      doc.status = KycDocumentStatus.REJECTED;
    }
    const saved = await this.docs.save(doc);
    await this.audit.log({
      action: 'kyc.review',
      entityType: 'kyc_document',
      entityId: id,
      after: { status: doc.status },
    });
    await this.recomputeVerification(doc.driverId);
    return saved;
  }

  /**
   * Recompute a driver's is_verified from their held documents against the mandatory types.
   * Also clears suspension if they are now fully verified. Returns the resulting flag.
   */
  async recomputeVerification(driverId: string): Promise<boolean> {
    const mandatory = await this.docTypes.find({ where: { isActive: true, isMandatory: true } });
    const held = await this.docs.find({ where: { driverId } });
    const verified = isDriverVerified(
      mandatory.map((t) => ({ code: t.code, requiresExpiry: t.requiresExpiry })),
      held.map((d) => ({
        documentTypeCode: d.documentTypeCode,
        status: d.status,
        expiresAt: d.expiresAt,
      })),
    );

    const profile = await this.profiles.findOne({ where: { id: driverId } });
    if (profile) {
      profile.isVerified = verified;
      if (verified) profile.isSuspended = false; // becoming verified lifts a KYC suspension
      await this.profiles.save(profile);
    }
    return verified;
  }

  /**
   * Expiry sweep (audit H3). For every VERIFIED document whose expiry has lapsed and whose type
   * has suspend_on_expiry, mark it expired, drop the driver's verification, suspend them, and
   * take them offline so dispatch stops offering them trips. Driven entirely off the
   * suspend_on_expiry flag — never a hardcoded document set.
   */
  async runExpirySweep(
    now: Date = new Date(),
  ): Promise<{ expired: number; suspendedDrivers: number }> {
    const suspendTypes = await this.docTypes.find({
      where: { suspendOnExpiry: true, requiresExpiry: true },
    });
    const suspendCodes = new Set(suspendTypes.map((t) => t.code));
    if (suspendCodes.size === 0) return { expired: 0, suspendedDrivers: 0 };

    const candidates = await this.docs.find({
      where: { status: KycDocumentStatus.VERIFIED, expiresAt: LessThanOrEqual(now) },
    });

    const affectedDrivers = new Set<string>();
    let expired = 0;
    for (const doc of candidates) {
      if (!suspendCodes.has(doc.documentTypeCode)) continue;
      if (
        !isExpired(
          { documentTypeCode: doc.documentTypeCode, status: doc.status, expiresAt: doc.expiresAt },
          now,
        )
      )
        continue;
      doc.status = KycDocumentStatus.EXPIRED;
      await this.docs.save(doc);
      expired += 1;
      affectedDrivers.add(doc.driverId);
    }

    for (const driverId of affectedDrivers) {
      const profile = await this.profiles.findOne({ where: { id: driverId } });
      if (profile) {
        profile.isVerified = false;
        profile.isSuspended = true;
        profile.availability = DriverAvailability.OFFLINE;
        await this.profiles.save(profile);
        await this.audit.log({
          action: 'kyc.auto_suspend',
          entityType: 'driver_profile',
          entityId: driverId,
        });
      }
    }

    if (expired > 0) {
      this.logger.warn(
        `KYC expiry sweep: expired ${expired} document(s), suspended ${affectedDrivers.size} driver(s).`,
      );
    }
    return { expired, suspendedDrivers: affectedDrivers.size };
  }
}
