export enum TicketStatus {
  OPEN = 'open',
  IN_PROGRESS = 'in_progress',
  WAITING = 'waiting', // waiting on the requester
  RESOLVED = 'resolved',
  CLOSED = 'closed',
}

export enum TicketPriority {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  URGENT = 'urgent',
}

/** Who authored a ticket or a message on it. */
export enum PartyType {
  CUSTOMER = 'customer',
  DRIVER = 'driver',
  ADMIN = 'admin',
}
