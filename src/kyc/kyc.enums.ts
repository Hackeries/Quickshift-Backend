/** Lifecycle of a submitted KYC document. */
export enum KycDocumentStatus {
  PENDING = 'pending', // submitted, awaiting review
  VERIFIED = 'verified', // approved by an admin
  REJECTED = 'rejected', // rejected by an admin
  EXPIRED = 'expired', // was verified, but its expiry lapsed (set by the expiry job)
}
