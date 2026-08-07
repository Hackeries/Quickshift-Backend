/**
 * Catalog vocabularies. Kept as string enums validated at the DTO layer (class-validator)
 * rather than Postgres enum types, so the catalog vocabulary can grow without an
 * ALTER TYPE migration each time — appropriate for reference data that evolves per launch
 * city. The compatibility-relevant booleans/dimensions on vehicle types are real typed
 * columns (the H1 fix), not free-form.
 */

/** How a category is priced. Machine Shifting is quotation-only (§4.1a). */
export enum PricingMode {
  INSTANT = 'instant',
  QUOTATION = 'quotation',
}

export enum VehicleBodyType {
  OPEN = 'open',
  CLOSED = 'closed',
  CONTAINER = 'container',
  FLATBED = 'flatbed',
  CRANE_MOUNTED = 'crane_mounted',
  BOX = 'box',
}

export enum MaterialUnit {
  BAG = 'bag',
  TONNE = 'tonne',
  KG = 'kg',
  PIECE = 'piece',
  BUNDLE = 'bundle',
  SQFT = 'sqft',
  CFT = 'cft',
  TRIP = 'trip',
}

/** Who a KYC document belongs to (§5). */
export enum KycAppliesTo {
  DRIVER = 'driver',
  VEHICLE = 'vehicle',
  FLEET = 'fleet',
}
