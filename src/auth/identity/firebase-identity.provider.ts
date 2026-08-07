import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { App } from 'firebase-admin/app';
import { AppException } from '../../common/errors/app-exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { IdentityProvider, VerifiedIdentity } from './identity-provider.interface';

/**
 * Production identity provider. Verifies a Firebase ID token (signature, expiry, audience
 * = our Firebase project) and extracts the verified phone number + uid.
 *
 * firebase-admin is imported dynamically so dev/test runs that use the local provider
 * never load it or require credentials.
 */
@Injectable()
export class FirebaseIdentityProvider implements IdentityProvider {
  private readonly logger = new Logger(FirebaseIdentityProvider.name);
  private appPromise?: Promise<App>;

  constructor(private readonly config: ConfigService) {}

  private async getApp(): Promise<App> {
    if (!this.appPromise) {
      this.appPromise = (async () => {
        const { initializeApp, getApps, cert } = await import('firebase-admin/app');
        if (getApps().length) return getApps()[0];
        const projectId = this.config.get<string>('FIREBASE_PROJECT_ID');
        const clientEmail = this.config.get<string>('FIREBASE_CLIENT_EMAIL');
        const privateKeyRaw = this.config.get<string>('FIREBASE_PRIVATE_KEY');
        if (!projectId || !clientEmail || !privateKeyRaw) {
          throw new AppException(ErrorCode.SERVICE_UNAVAILABLE, {
            message: 'Firebase identity provider is selected but not configured.',
          });
        }
        // Env-stored private keys usually have escaped newlines.
        const privateKey = privateKeyRaw.replace(/\\n/g, '\n');
        return initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) });
      })();
    }
    return this.appPromise;
  }

  async verify(token: string): Promise<VerifiedIdentity> {
    try {
      const app = await this.getApp();
      const { getAuth } = await import('firebase-admin/auth');
      const decoded = await getAuth(app).verifyIdToken(token, true);
      const phone = decoded.phone_number;
      if (!phone) {
        throw new AppException(ErrorCode.IDENTITY_TOKEN_INVALID, {
          message: 'Firebase token has no verified phone number.',
        });
      }
      return { phone, providerUid: decoded.uid };
    } catch (err) {
      if (err instanceof AppException) throw err;
      this.logger.debug({ msg: 'Firebase token verification failed' });
      throw new AppException(ErrorCode.IDENTITY_TOKEN_INVALID, {
        message: 'Invalid Firebase identity token.',
      });
    }
  }
}
