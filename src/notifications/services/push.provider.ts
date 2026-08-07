import { Injectable, Logger } from '@nestjs/common';

export interface PushMessage {
  token: string;
  title: string;
  body: string;
  data?: Record<string, string>;
}

/**
 * Push delivery seam. In production this wraps FCM (Android/web) and APNs (iOS); here it logs.
 * Swapping in the real SDK is a single-file change — the rest of the system depends only on
 * this interface.
 */
@Injectable()
export class PushProvider {
  private readonly logger = new Logger(PushProvider.name);

  async send(message: PushMessage): Promise<void> {
    this.logger.debug(`[push] → ${message.token.slice(0, 8)}… "${message.title}": ${message.body}`);
  }
}
