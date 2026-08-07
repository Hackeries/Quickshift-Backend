import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { getRequestContext } from '../common/context/request-context';
import { SubjectType } from '../common/auth/auth.constants';
import { AuditLogEntity } from './audit-log.entity';

export interface AuditInput {
  action: string;
  actorType?: SubjectType;
  actorId?: string | null;
  endpoint?: string | null;
  entityType?: string | null;
  entityId?: string | null;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  ip?: string | null;
}

/**
 * Append-only audit logging. Call sites stay one-liners because actor + request id are
 * pulled from the request context when not supplied. There is deliberately no update or
 * delete method — the table is immutable by construction.
 */
@Injectable()
export class AuditService {
  constructor(
    @InjectRepository(AuditLogEntity)
    private readonly repo: Repository<AuditLogEntity>,
  ) {}

  async log(input: AuditInput): Promise<void> {
    const ctx = getRequestContext();
    const actorType =
      input.actorType ?? (ctx?.actorType as SubjectType | undefined) ?? SubjectType.SYSTEM;
    const actorId = input.actorId ?? ctx?.actorId ?? null;

    const row = this.repo.create({
      actorType,
      actorId,
      action: input.action,
      endpoint: input.endpoint ?? null,
      entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
      before: input.before ?? null,
      after: input.after ?? null,
      ip: input.ip ?? null,
      requestId: ctx?.requestId ?? null,
    });
    await this.repo.save(row);
  }

  async list(params: {
    limit: number;
    offset: number;
    action?: string;
    actorId?: string;
  }): Promise<{ items: AuditLogEntity[]; total: number }> {
    const qb = this.repo.createQueryBuilder('a').orderBy('a.created_at', 'DESC');
    if (params.action) qb.andWhere('a.action = :action', { action: params.action });
    if (params.actorId) qb.andWhere('a.actor_id = :actorId', { actorId: params.actorId });
    qb.limit(params.limit).offset(params.offset);
    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }
}
