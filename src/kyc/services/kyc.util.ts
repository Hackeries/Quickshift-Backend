import { KycDocumentStatus } from '../kyc.enums';

export interface RequiredType {
  code: string;
  requiresExpiry: boolean;
}

export interface HeldDocument {
  documentTypeCode: string;
  status: KycDocumentStatus;
  expiresAt: Date | null;
}

/**
 * Pure verification rule: a driver is verified iff, for every MANDATORY document type, they
 * hold a VERIFIED document that (if the type requires an expiry) has not lapsed. Isolated so it
 * can be unit-tested exhaustively without a database.
 */
export function isDriverVerified(
  requiredTypes: RequiredType[],
  held: HeldDocument[],
  now: Date = new Date(),
): boolean {
  if (requiredTypes.length === 0) return false; // nothing to verify against → not verified
  return requiredTypes.every((type) => {
    const doc = held.find((d) => d.documentTypeCode === type.code);
    if (!doc || doc.status !== KycDocumentStatus.VERIFIED) return false;
    if (type.requiresExpiry) {
      if (!doc.expiresAt) return false;
      if (doc.expiresAt.getTime() <= now.getTime()) return false;
    }
    return true;
  });
}

/** A verified document is expiry-eligible for suspension when its expiry has passed. */
export function isExpired(doc: HeldDocument, now: Date = new Date()): boolean {
  return (
    doc.status === KycDocumentStatus.VERIFIED &&
    doc.expiresAt != null &&
    doc.expiresAt.getTime() <= now.getTime()
  );
}
