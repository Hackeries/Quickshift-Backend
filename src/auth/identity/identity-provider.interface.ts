export const IDENTITY_PROVIDER = 'IDENTITY_PROVIDER';

export interface VerifiedIdentity {
  /** E.164 phone number, e.g. +919999999999. */
  phone: string;
  /** Stable provider-specific user id (Firebase uid, or a local-derived id). */
  providerUid: string;
}

/**
 * Abstraction over the OTP identity provider. The mobile app performs the OTP exchange
 * with the provider and hands us a token to verify; we never see the OTP itself.
 *
 *   - FirebaseIdentityProvider (prod/staging): verifies a Firebase ID token.
 *   - LocalIdentityProvider (dev/test): accepts a structured stub so development and CI
 *     never need real Firebase credentials.
 */
export interface IdentityProvider {
  verify(token: string): Promise<VerifiedIdentity>;
}
