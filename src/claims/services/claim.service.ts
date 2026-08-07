import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AppException } from '../../common/errors/app-exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { AuditService } from '../../audit/audit.service';
import { BookingEntity } from '../../booking/entities/booking.entity';
import { BookingStatus } from '../../booking/booking.enums';
import { WalletService } from '../../settlement/services/wallet.service';
import { LedgerEntryType } from '../../settlement/settlement.enums';
import { toPaise } from '../../settlement/services/settlement-calculator.service';
import { ClaimEntity } from '../entities/claim.entity';
import { ClaimStatus } from '../claims.enums';
import { FileClaimDto } from '../dto/file-claim.dto';
import { ResolveClaimDto } from '../dto/resolve-claim.dto';

@Injectable()
export class ClaimService {
  constructor(
    @InjectRepository(ClaimEntity) private readonly claims: Repository<ClaimEntity>,
    @InjectRepository(BookingEntity) private readonly bookings: Repository<BookingEntity>,
    private readonly dataSource: DataSource,
    private readonly wallet: WalletService,
    private readonly audit: AuditService,
  ) {}

  /** Customer files a claim against their delivered/in-transit booking, capped at goods value. */
  async file(customerId: string, dto: FileClaimDto): Promise<ClaimEntity> {
    const booking = await this.bookings.findOne({ where: { id: dto.bookingId } });
    if (!booking || booking.customerId !== customerId) {
      throw new AppException(ErrorCode.BOOKING_NOT_FOUND, { message: 'Booking not found.' });
    }
    const claimable: BookingStatus[] = [
      BookingStatus.IN_TRANSIT,
      BookingStatus.DELIVERED,
      BookingStatus.SETTLED,
    ];
    if (!claimable.includes(booking.status)) {
      throw new AppException(ErrorCode.CLAIM_NOT_CLAIMABLE_STATUS, {
        message: `Claims can only be filed once goods are in transit or delivered (status: ${booking.status}).`,
      });
    }

    const goodsValue = Number(booking.declaredGoodsValue);
    if (!goodsValue || goodsValue <= 0) {
      throw new AppException(ErrorCode.GOODS_VALUE_NOT_DECLARED, {
        message: 'No declared goods value on this booking; a claim cannot be assessed.',
      });
    }
    if (dto.claimedAmount > goodsValue) {
      throw new AppException(ErrorCode.CLAIM_EXCEEDS_GOODS_VALUE, {
        message: `Claimed amount exceeds the declared goods value (₹${goodsValue}).`,
        details: { declaredGoodsValue: goodsValue },
      });
    }

    const claim = await this.claims.save(
      this.claims.create({
        bookingId: dto.bookingId,
        customerId,
        claimType: dto.claimType,
        claimedAmountPaise: String(toPaise(dto.claimedAmount)),
        description: dto.description,
        photoKeys: dto.photoKeys ?? [],
        status: ClaimStatus.FILED,
      }),
    );
    await this.audit.log({
      action: 'claim.file',
      entityType: 'claim',
      entityId: claim.id,
      after: { bookingId: dto.bookingId },
    });
    return claim;
  }

  listForCustomer(customerId: string): Promise<ClaimEntity[]> {
    return this.claims.find({ where: { customerId }, order: { createdAt: 'DESC' } });
  }

  list(status?: ClaimStatus): Promise<ClaimEntity[]> {
    return this.claims.find({
      where: status ? { status } : {},
      order: { createdAt: 'DESC' },
      take: 200,
    });
  }

  async getOrThrow(id: string): Promise<ClaimEntity> {
    const c = await this.claims.findOne({ where: { id } });
    if (!c) throw new AppException(ErrorCode.CLAIM_NOT_FOUND, { message: 'Claim not found.' });
    return c;
  }

  /** Admin moves a filed claim into review. */
  async startReview(id: string, reviewerId: string): Promise<ClaimEntity> {
    const claim = await this.getOrThrow(id);
    if (claim.status !== ClaimStatus.FILED) {
      throw new AppException(ErrorCode.CLAIM_INVALID_STATE, {
        message: `Claim is "${claim.status}", not filed.`,
      });
    }
    claim.status = ClaimStatus.UNDER_REVIEW;
    claim.reviewerId = reviewerId;
    const saved = await this.claims.save(claim);
    await this.audit.log({ action: 'claim.review', entityType: 'claim', entityId: id });
    return saved;
  }

  /**
   * Admin resolves a claim under review: approve (with a resolved amount ≤ claimed, optionally
   * charged to the driver's wallet) or reject. Approval + wallet charge are one transaction.
   */
  async resolve(id: string, reviewerId: string, dto: ResolveClaimDto): Promise<ClaimEntity> {
    const claim = await this.getOrThrow(id);
    if (claim.status !== ClaimStatus.UNDER_REVIEW && claim.status !== ClaimStatus.FILED) {
      throw new AppException(ErrorCode.CLAIM_INVALID_STATE, {
        message: `Claim is "${claim.status}" and cannot be resolved.`,
      });
    }

    if (!dto.approve) {
      claim.status = ClaimStatus.REJECTED;
      claim.reviewerId = reviewerId;
      claim.reviewNotes = dto.notes ?? null;
      claim.resolvedAt = new Date();
      const saved = await this.claims.save(claim);
      await this.audit.log({ action: 'claim.reject', entityType: 'claim', entityId: id });
      return saved;
    }

    const claimedPaise = Number(claim.claimedAmountPaise);
    const resolvedPaise = dto.resolvedAmount != null ? toPaise(dto.resolvedAmount) : claimedPaise;
    if (resolvedPaise > claimedPaise) {
      throw new AppException(ErrorCode.CLAIM_EXCEEDS_GOODS_VALUE, {
        message: 'Resolved amount cannot exceed the claimed amount.',
      });
    }

    const booking = await this.bookings.findOne({ where: { id: claim.bookingId } });

    const saved = await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(ClaimEntity);
      claim.status = ClaimStatus.RESOLVED;
      claim.reviewerId = reviewerId;
      claim.reviewNotes = dto.notes ?? null;
      claim.resolvedAmountPaise = String(resolvedPaise);
      claim.chargedToDriver = Boolean(dto.chargeToDriver);
      claim.resolvedAt = new Date();
      const row = await repo.save(claim);

      // If the driver is at fault, debit their wallet (allowed to go negative — a genuine
      // liability the driver owes, recovered from future earnings).
      if (dto.chargeToDriver && booking?.assignedDriverId && resolvedPaise > 0) {
        await this.wallet.applyEntries(
          manager,
          booking.assignedDriverId,
          [
            {
              entryType: LedgerEntryType.CLAIM_CHARGE,
              amountPaise: -resolvedPaise,
              bookingId: claim.bookingId,
              description: `Claim ${row.id} charged to driver`,
            },
          ],
          { allowNegative: true },
        );
      }
      return row;
    });

    await this.audit.log({
      action: 'claim.resolve',
      entityType: 'claim',
      entityId: id,
      after: {
        resolvedAmountPaise: saved.resolvedAmountPaise,
        chargedToDriver: saved.chargedToDriver,
      },
    });
    return saved;
  }
}
