import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { SubjectType } from '../common/auth/auth.constants';

/**
 * Append-only audit record. Written for every sensitive action (admin login, admin
 * creation, refresh-reuse family revocation, and — from later milestones — every pricing,
 * commission, and config change). There is no update or delete path at the service layer;
 * this is the table §4.3/§3 rely on to make disputes and abuse resolvable.
 */
@Entity({ name: 'audit_logs' })
export class AuditLogEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'actor_type', type: 'enum', enum: SubjectType })
  actorType!: SubjectType;

  @Index('ix_audit_actor')
  @Column({ name: 'actor_id', type: 'uuid', nullable: true })
  actorId!: string | null;

  @Index('ix_audit_action')
  @Column({ type: 'varchar', length: 128 })
  action!: string;

  @Column({ type: 'varchar', length: 512, nullable: true })
  endpoint!: string | null;

  @Column({ name: 'entity_type', type: 'varchar', length: 64, nullable: true })
  entityType!: string | null;

  @Column({ name: 'entity_id', type: 'varchar', length: 64, nullable: true })
  entityId!: string | null;

  @Column({ type: 'jsonb', nullable: true })
  before!: Record<string, unknown> | null;

  @Column({ type: 'jsonb', nullable: true })
  after!: Record<string, unknown> | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  ip!: string | null;

  @Column({ name: 'request_id', type: 'varchar', length: 64, nullable: true })
  requestId!: string | null;

  @Index('ix_audit_created_at')
  @Column({ name: 'created_at', type: 'timestamptz', default: () => 'now()' })
  createdAt!: Date;
}
