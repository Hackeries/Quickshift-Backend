/** Lifecycle of a manual quotation (§4.1a — Machine Shifting and other quotation categories). */
export enum QuotationStatus {
  REQUESTED = 'requested', // customer asked; awaiting ops pricing
  QUOTED = 'quoted', // ops set a price; awaiting customer decision
  ACCEPTED = 'accepted', // customer accepted; converted to a booking
  REJECTED = 'rejected', // declined by customer or ops
  EXPIRED = 'expired', // quote lapsed before acceptance
}
