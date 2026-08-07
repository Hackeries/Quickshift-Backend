import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../common/database/base.entity';
import { PartyType, TicketPriority, TicketStatus } from '../support.enums';

/** A support ticket raised by a customer or driver, optionally linked to a booking. */
@Entity({ name: 'support_tickets' })
export class SupportTicketEntity extends BaseEntity {
  @Index('ix_support_tickets_raiser', ['raisedById'])
  @Column({ name: 'raised_by_type', type: 'varchar', length: 16 })
  raisedByType!: PartyType;

  @Column({ name: 'raised_by_id', type: 'uuid' })
  raisedById!: string;

  @Column({ name: 'booking_id', type: 'uuid', nullable: true })
  bookingId!: string | null;

  @Column({ type: 'varchar', length: 200 })
  subject!: string;

  @Column({ type: 'text' })
  description!: string;

  @Column({ type: 'varchar', length: 16, default: TicketPriority.MEDIUM })
  priority!: TicketPriority;

  @Index('ix_support_tickets_status')
  @Column({ type: 'varchar', length: 16, default: TicketStatus.OPEN })
  status!: TicketStatus;

  @Column({ name: 'assigned_to', type: 'uuid', nullable: true })
  assignedTo!: string | null;

  @Column({ name: 'resolved_at', type: 'timestamptz', nullable: true })
  resolvedAt!: Date | null;
}
