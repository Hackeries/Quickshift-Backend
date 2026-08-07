import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AppException } from '../../common/errors/app-exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { AuditService } from '../../audit/audit.service';
import { SupportTicketEntity } from '../entities/support-ticket.entity';
import { SupportMessageEntity } from '../entities/support-message.entity';
import { PartyType, TicketStatus } from '../support.enums';
import { AddMessageDto, CreateTicketDto, UpdateTicketDto } from '../dto/support.dto';

@Injectable()
export class SupportService {
  constructor(
    @InjectRepository(SupportTicketEntity)
    private readonly tickets: Repository<SupportTicketEntity>,
    @InjectRepository(SupportMessageEntity)
    private readonly messages: Repository<SupportMessageEntity>,
    private readonly audit: AuditService,
  ) {}

  /** A customer or driver opens a ticket (the opening description becomes the first message). */
  async create(
    raisedByType: PartyType,
    raisedById: string,
    dto: CreateTicketDto,
  ): Promise<SupportTicketEntity> {
    const ticket = await this.tickets.save(
      this.tickets.create({
        raisedByType,
        raisedById,
        bookingId: dto.bookingId ?? null,
        subject: dto.subject,
        description: dto.description,
        priority: dto.priority,
        status: TicketStatus.OPEN,
      }),
    );
    await this.messages.save(
      this.messages.create({
        ticketId: ticket.id,
        authorType: raisedByType,
        authorId: raisedById,
        body: dto.description,
      }),
    );
    return ticket;
  }

  listMine(raisedById: string): Promise<SupportTicketEntity[]> {
    return this.tickets.find({ where: { raisedById }, order: { createdAt: 'DESC' } });
  }

  list(status?: TicketStatus): Promise<SupportTicketEntity[]> {
    return this.tickets.find({
      where: status ? { status } : {},
      order: { createdAt: 'DESC' },
      take: 200,
    });
  }

  private async getOrThrow(id: string): Promise<SupportTicketEntity> {
    const t = await this.tickets.findOne({ where: { id } });
    if (!t) throw new AppException(ErrorCode.TICKET_NOT_FOUND, { message: 'Ticket not found.' });
    return t;
  }

  /** Fetch a ticket the requester owns, with its thread. */
  async getForRequester(raisedById: string, id: string) {
    const ticket = await this.getOrThrow(id);
    if (ticket.raisedById !== raisedById) {
      throw new AppException(ErrorCode.TICKET_NOT_FOUND, { message: 'Ticket not found.' });
    }
    return { ticket, thread: await this.thread(id) };
  }

  async getForAdmin(id: string) {
    const ticket = await this.getOrThrow(id);
    return { ticket, thread: await this.thread(id) };
  }

  private thread(ticketId: string): Promise<SupportMessageEntity[]> {
    return this.messages.find({ where: { ticketId }, order: { createdAt: 'ASC' } });
  }

  /** Add a message. Requester or admin; a closed ticket can't take new messages. */
  async addMessage(
    id: string,
    authorType: PartyType,
    authorId: string,
    dto: AddMessageDto,
    requesterId?: string,
  ): Promise<SupportMessageEntity> {
    const ticket = await this.getOrThrow(id);
    if (requesterId && ticket.raisedById !== requesterId) {
      throw new AppException(ErrorCode.TICKET_NOT_FOUND, { message: 'Ticket not found.' });
    }
    if (ticket.status === TicketStatus.CLOSED) {
      throw new AppException(ErrorCode.TICKET_CLOSED, { message: 'This ticket is closed.' });
    }
    // A requester reply on a resolved/waiting ticket reopens it to in_progress.
    if (
      authorType !== PartyType.ADMIN &&
      (ticket.status === TicketStatus.RESOLVED || ticket.status === TicketStatus.WAITING)
    ) {
      ticket.status = TicketStatus.IN_PROGRESS;
      ticket.resolvedAt = null;
      await this.tickets.save(ticket);
    }
    return this.messages.save(
      this.messages.create({ ticketId: id, authorType, authorId, body: dto.body }),
    );
  }

  /** Admin updates status/priority/assignment. */
  async update(id: string, adminId: string, dto: UpdateTicketDto): Promise<SupportTicketEntity> {
    const ticket = await this.getOrThrow(id);
    if (dto.priority !== undefined) ticket.priority = dto.priority;
    if (dto.assignedTo !== undefined) ticket.assignedTo = dto.assignedTo;
    if (dto.status !== undefined) {
      ticket.status = dto.status;
      ticket.resolvedAt =
        dto.status === TicketStatus.RESOLVED || dto.status === TicketStatus.CLOSED
          ? new Date()
          : null;
    }
    const saved = await this.tickets.save(ticket);
    await this.audit.log({
      action: 'support.update',
      entityType: 'support_ticket',
      entityId: id,
      after: { status: ticket.status },
    });
    return saved;
  }
}
