import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * Persisted record of an idempotent request.
 *
 * Stored in Postgres (not Redis) deliberately: this table guards money paths later
 * (confirm/accept/complete/settle/pay), and it must survive a cache flush — a lost
 * idempotency record could mean a double charge. Uniqueness on (key, method, path)
 * lets the same key be safely reused across distinct endpoints while still collapsing
 * retries of the *same* call.
 */
@Entity({ name: 'idempotency_keys' })
@Index('uq_idempotency_key_scope', ['idempotencyKey', 'method', 'path'], { unique: true })
export class IdempotencyKeyEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'idempotency_key', type: 'varchar', length: 255 })
  idempotencyKey!: string;

  @Column({ type: 'varchar', length: 10 })
  method!: string;

  @Column({ type: 'varchar', length: 512 })
  path!: string;

  /** SHA-256 of the request body — detects a reused key with a different payload. */
  @Column({ name: 'request_hash', type: 'char', length: 64 })
  requestHash!: string;

  /** null while the original request is still in flight. */
  @Column({ name: 'response_status', type: 'int', nullable: true })
  responseStatus!: number | null;

  /** JSON-serialised response snapshot, replayed verbatim on an idempotent retry. */
  @Column({ name: 'response_body', type: 'text', nullable: true })
  responseBody!: string | null;

  @Column({ name: 'created_at', type: 'timestamptz', default: () => 'now()' })
  createdAt!: Date;

  @Column({ name: 'completed_at', type: 'timestamptz', nullable: true })
  completedAt!: Date | null;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt!: Date;
}
