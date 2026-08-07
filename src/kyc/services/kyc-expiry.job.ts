import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { KycService } from './kyc.service';

/** Runs the KYC document-expiry sweep on a schedule (daily). */
@Injectable()
export class KycExpiryJob {
  private readonly logger = new Logger(KycExpiryJob.name);

  constructor(private readonly kyc: KycService) {}

  @Cron(CronExpression.EVERY_DAY_AT_2AM, { name: 'kyc-expiry-sweep' })
  async handle(): Promise<void> {
    try {
      const result = await this.kyc.runExpirySweep();
      if (result.expired > 0) {
        this.logger.log(`KYC expiry sweep completed: ${JSON.stringify(result)}`);
      }
    } catch (err) {
      this.logger.error(`KYC expiry sweep failed: ${(err as Error).message}`);
    }
  }
}
