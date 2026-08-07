import { ErrorCode } from '../../common/errors/error-codes';
import { LocalIdentityProvider } from './local-identity.provider';

describe('LocalIdentityProvider', () => {
  const provider = new LocalIdentityProvider();

  it('accepts a valid dev token and returns phone + stable provider uid', async () => {
    const a = await provider.verify('dev:+919999999999');
    expect(a.phone).toBe('+919999999999');
    expect(a.providerUid).toMatch(/^local:/);

    const b = await provider.verify('dev:+919999999999');
    expect(b.providerUid).toBe(a.providerUid); // deterministic
  });

  it('rejects a token without the dev: prefix', async () => {
    await expect(provider.verify('+919999999999')).rejects.toMatchObject({
      code: ErrorCode.IDENTITY_TOKEN_INVALID,
    });
  });

  it('rejects a non-E.164 phone', async () => {
    await expect(provider.verify('dev:12345')).rejects.toMatchObject({
      code: ErrorCode.IDENTITY_TOKEN_INVALID,
    });
  });

  it('rejects an empty token', async () => {
    await expect(provider.verify('')).rejects.toMatchObject({
      code: ErrorCode.IDENTITY_TOKEN_INVALID,
    });
  });
});
