import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { AppException } from '../../common/errors/app-exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { IdentityProvider, VerifiedIdentity } from './identity-provider.interface';

const E164 = /^\+[1-9]\d{7,14}$/;

/**
 * Development / test identity provider.
 *
 * Accepts a structured stub token so login works end-to-end with no external credentials:
 *
 *     "dev:+919999999999"
 *
 * The phone must be valid E.164. The provider uid is derived deterministically from the
 * phone so repeat logins map to the same user. This keeps the "dev never blocks on
 * external credentials" rule while exercising the full real login path.
 */
@Injectable()
export class LocalIdentityProvider implements IdentityProvider {
  async verify(token: string): Promise<VerifiedIdentity> {
    const match = /^dev:(\+[0-9]+)$/.exec(token?.trim() ?? '');
    if (!match) {
      throw new AppException(ErrorCode.IDENTITY_TOKEN_INVALID, {
        message: 'Local identity token must look like "dev:+<E164 phone>".',
      });
    }
    const phone = match[1];
    if (!E164.test(phone)) {
      throw new AppException(ErrorCode.IDENTITY_TOKEN_INVALID, {
        message: 'Phone in the local identity token is not valid E.164.',
      });
    }
    const providerUid = 'local:' + createHash('sha256').update(phone).digest('hex').slice(0, 32);
    return { phone, providerUid };
  }
}
