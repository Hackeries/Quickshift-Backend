import { isDriverVerified, isExpired } from './kyc.util';
import { KycDocumentStatus } from '../kyc.enums';

const V = KycDocumentStatus.VERIFIED;
const P = KycDocumentStatus.PENDING;

describe('isDriverVerified', () => {
  it('is false when there are no required types', () => {
    expect(isDriverVerified([], [])).toBe(false);
  });

  it('is true when every mandatory type has a verified, non-expired doc', () => {
    const future = new Date(Date.now() + 86_400_000);
    const verified = isDriverVerified(
      [
        { code: 'license', requiresExpiry: false },
        { code: 'insurance', requiresExpiry: true },
      ],
      [
        { documentTypeCode: 'license', status: V, expiresAt: null },
        { documentTypeCode: 'insurance', status: V, expiresAt: future },
      ],
    );
    expect(verified).toBe(true);
  });

  it('is false when a mandatory doc is only pending', () => {
    expect(
      isDriverVerified(
        [{ code: 'license', requiresExpiry: false }],
        [{ documentTypeCode: 'license', status: P, expiresAt: null }],
      ),
    ).toBe(false);
  });

  it('is false when an expiry-required doc has no expiry date', () => {
    expect(
      isDriverVerified(
        [{ code: 'insurance', requiresExpiry: true }],
        [{ documentTypeCode: 'insurance', status: V, expiresAt: null }],
      ),
    ).toBe(false);
  });

  it('is false when an expiry-required doc has already lapsed', () => {
    const past = new Date(Date.now() - 1000);
    expect(
      isDriverVerified(
        [{ code: 'insurance', requiresExpiry: true }],
        [{ documentTypeCode: 'insurance', status: V, expiresAt: past }],
      ),
    ).toBe(false);
  });

  it('is false when a mandatory type is missing entirely', () => {
    expect(
      isDriverVerified(
        [
          { code: 'license', requiresExpiry: false },
          { code: 'insurance', requiresExpiry: true },
        ],
        [{ documentTypeCode: 'license', status: V, expiresAt: null }],
      ),
    ).toBe(false);
  });
});

describe('isExpired', () => {
  it('flags a verified doc past its expiry', () => {
    expect(
      isExpired({ documentTypeCode: 'x', status: V, expiresAt: new Date(Date.now() - 1) }),
    ).toBe(true);
  });
  it('does not flag a verified doc with a future expiry', () => {
    expect(
      isExpired({ documentTypeCode: 'x', status: V, expiresAt: new Date(Date.now() + 86_400_000) }),
    ).toBe(false);
  });
  it('does not flag a non-verified doc', () => {
    expect(
      isExpired({ documentTypeCode: 'x', status: P, expiresAt: new Date(Date.now() - 1) }),
    ).toBe(false);
  });
  it('does not flag a doc without an expiry', () => {
    expect(isExpired({ documentTypeCode: 'x', status: V, expiresAt: null })).toBe(false);
  });
});
