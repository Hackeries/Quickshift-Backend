import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../common/database/base.entity';
import { PartyType } from '../support.enums';

/** A threaded message on a support ticket. Append-only conversation. */
@Entity({ name: 'support_messages' })
export class SupportMessageEntity extends BaseEntity {
  @Index('ix_support_messages_ticket', ['ticketId'])
  @Column({ name: 'ticket_id', type: 'uuid' })
  ticketId!: string;

  @Column({ name: 'author_type', type: 'varchar', length: 16 })
  authorType!: PartyType;

  @Column({ name: 'author_id', type: 'uuid' })
  authorId!: string;

  @Column({ type: 'text' })
  body!: string;
}
