import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { DataSource } from 'typeorm';
import { BookingEventName, BookingCancellationFeeEvent } from '../../booking/events/booking-events';
import { LedgerEntryType } from '../settlement.enums';
import { toPaise } from './settlement-calculator.service';
import { WalletService } from './wallet.service';

/**
 * Credits the driver's wallet with a cancellation fee when a customer cancels a committed
 * booking — the driver is compensated for the wasted trip. Recorded as a ledger entry so the
 * balance stays reconcilable.
 */
@Injectable()
export class CancellationFeeListener {
  private readonly logger = new Logger(CancellationFeeListener.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly wallet: WalletService,
  ) {}

  @OnEvent(BookingEventName.CANCELLATION_FEE)
  async onCancellationFee(event: BookingCancellationFeeEvent): Promise<void> {
    try {
      await this.dataSource.transaction(async (manager) => {
        await this.wallet.applyEntries(manager, event.driverId, [
          {
            entryType: LedgerEntryType.CANCELLATION_FEE,
            amountPaise: toPaise(event.feeRupees),
            bookingId: event.bookingId,
            description: 'Cancellation fee compensation',
          },
        ]);
      });
    } catch (err) {
      this.logger.error(
        `Cancellation-fee credit failed for booking ${event.bookingId}: ${(err as Error).message}`,
      );
    }
  }
}
