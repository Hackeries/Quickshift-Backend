import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { DISPATCH_QUEUE, DispatchJob, OfferTimeoutJobData } from './dispatch.queue';
import { DispatchService } from '../services/dispatch.service';

/**
 * BullMQ worker for the dispatch queue. The acceptance-window timeout runs HERE, off the
 * request path (audit H4) — a delayed job fires when an offer's window elapses and, if still
 * unanswered, re-offers to the next driver.
 */
@Processor(DISPATCH_QUEUE)
export class DispatchProcessor extends WorkerHost {
  private readonly logger = new Logger(DispatchProcessor.name);

  constructor(private readonly dispatch: DispatchService) {
    super();
  }

  async process(job: Job): Promise<void> {
    if (job.name === DispatchJob.OFFER_TIMEOUT) {
      await this.dispatch.handleOfferTimeout(job.data as OfferTimeoutJobData);
    } else {
      this.logger.warn(`Unknown dispatch job: ${job.name}`);
    }
  }
}
