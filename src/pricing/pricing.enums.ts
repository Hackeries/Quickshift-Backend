/** Lifecycle of a pricing version. A published version is immutable. */
export enum PricingVersionStatus {
  DRAFT = 'draft',
  PUBLISHED = 'published',
  ARCHIVED = 'archived',
}

export enum CouponType {
  FLAT = 'flat',
  PERCENT = 'percent',
}
