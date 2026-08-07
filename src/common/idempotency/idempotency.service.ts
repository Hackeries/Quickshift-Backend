import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash } from 'node:crypto';
import { QueryFailedError, Repository } from 'typeorm';
import { IdempotencyKeyEntity } from './idempotency-key.entity';

export type BeginResult =
  | { outcome: 'proceed' }
  | { outcome: 'replay'; status: number; body: unknown }
  | { outcome: 'in_progress' }
  | { outcome: 'conflict' };

const UNIQUE_VIOLATION = '23505';

/**
 * Core idempotency decision logic, deliberately separated from the interceptor so it can
 * be unit-tested against a mocked repository. Handles the four outcomes:
 *
 *   proceed      — this caller is the first to claim (key, method, path); run the handler.
 *   replay       — a completed response already exists for an identical request; return it.
 *   in_progress  — an identical request is still running; tell the client to retry later.
 *   conflict     — the same key was reused with a *different* payload; reject.
 */
@Injectable()
export class IdempotencyService {
  constructor(
    @InjectRepository(IdempotencyKeyEntity)
    private readonly repo: Repository<IdempotencyKeyEntity>,
  ) {}

  private isUniqueViolation(err: unknown): boolean {
    if (!(err instanceof QueryFailedError)) return false;
    const direct = (err as { code?: string }).code;
    const driver = (err as { driverError?: { code?: string } }).driverError?.code;
    return direct === UNIQUE_VIOLATION || driver === UNIQUE_VIOLATION;
  }

  hashBody(body: unknown): string {
    const serialised = body === undefined ? '' : JSON.stringify(body);
    return createHash('sha256').update(serialised).digest('hex');
  }

  /**
   * Attempt to claim (key, method, path). Relies on the DB unique constraint as the
   * concurrency primitive — the first INSERT wins, everyone else reads the existing row.
   */
  async begin(
    key: string,
    method: string,
    path: string,
    requestHash: string,
    ttlHours: number,
  ): Promise<BeginResult> {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + ttlHours * 60 * 60 * 1000);

    try {
      const entity = this.repo.create({
        idempotencyKey: key,
        method,
        path,
        requestHash,
        responseStatus: null,
        responseBody: null,
        completedAt: null,
        expiresAt,
      });
      await this.repo.insert(entity);
      return { outcome: 'proceed' };
    } catch (err) {
      if (!this.isUniqueViolation(err)) {
        throw err;
      }
      // Someone already claimed this (key, method, path) — inspect the existing record.
      const existing = await this.repo.findOne({
        where: { idempotencyKey: key, method, path },
      });
      if (!existing) {
        // Extremely rare race (row expired/removed between insert-fail and read); let the
        // caller proceed rather than deadlock.
        return { outcome: 'proceed' };
      }

      if (existing.requestHash !== requestHash) {
        return { outcome: 'conflict' };
      }

      if (existing.responseStatus === null) {
        return { outcome: 'in_progress' };
      }

      return {
        outcome: 'replay',
        status: existing.responseStatus,
        body: existing.responseBody === null ? null : JSON.parse(existing.responseBody),
      };
    }
  }

  /** Persist the handler's response so future identical requests replay it. */
  async complete(
    key: string,
    method: string,
    path: string,
    status: number,
    body: unknown,
  ): Promise<void> {
    await this.repo.update(
      { idempotencyKey: key, method, path },
      {
        responseStatus: status,
        responseBody: body === undefined || body === null ? null : JSON.stringify(body),
        completedAt: new Date(),
      },
    );
  }

  /**
   * If the handler failed, release the in-flight claim so the client can retry cleanly
   * rather than being stuck on `in_progress` until TTL.
   */
  async release(key: string, method: string, path: string): Promise<void> {
    // Only delete rows that never completed — a completed row must stay for replay.
    await this.repo
      .createQueryBuilder()
      .delete()
      .from(IdempotencyKeyEntity)
      .where(
        'idempotency_key = :key AND method = :method AND path = :path AND response_status IS NULL',
        { key, method, path },
      )
      .execute();
  }
}
