/** Source of an e-way bill number. */
export enum EwayBillSource {
  PLATFORM_GENERATED = 'platform_generated', // via NIC/GSP integration (seam)
  CONSIGNOR_PROVIDED = 'consignor_provided', // number supplied by the customer/consignor
}

export enum EwayBillStatus {
  NOT_REQUIRED = 'not_required',
  PENDING = 'pending', // required but not yet present
  ACTIVE = 'active', // number on record, within validity
  EXPIRED = 'expired',
  CANCELLED = 'cancelled',
}

/** GST tax treatment for the service invoice. */
export enum GstTreatment {
  INTRA_STATE = 'intra_state', // CGST + SGST
  INTER_STATE = 'inter_state', // IGST
}
