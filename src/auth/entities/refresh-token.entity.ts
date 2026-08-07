import { Column, Entity, Index, PrimaryColumn } from 'typeorm';
import { AuthAudience, SubjectType } from '../../common/auth/auth.constants';

/**
 * One row per issued refresh token — the ledger that powers rotation + reuse detection +
 * family revocation.
 *
 *   - Tokens are grouped into a `familyId` (one login session).
 *   - Each rotation marks the old row `rotatedAt` and issues a new row in the same family.
 *   - Presenting an already-rotated or revoked token is a theft signal → the whole family
 *     is revoked.
 *   - The raw token is never stored; only its SHA-256 hash, for defense-in-depth.
 *
 * PK is the token's `jti` (UUID embedded in the JWT), so lookup on refresh is a direct hit.
 */
@Entity({ name: 'refresh_tokens' })
export class RefreshTokenEntity {
  @PrimaryColumn({ type: 'uuid' })
  jti!: string;

  @Index('ix_refresh_tokens_family')
  @Column({ name: 'family_id', type: 'uuid' })
  familyId!: string;

  @Column({ name: 'subject_type', type: 'enum', enum: SubjectType })
  subjectType!: SubjectType;

  @Index('ix_refresh_tokens_subject')
  @Column({ name: 'subject_id', type: 'uuid' })
  subjectId!: string;

  @Column({ type: 'enum', enum: AuthAudience })
  audience!: AuthAudience;

  @Column({ type: 'varchar', length: 32 })
  role!: string;

  @Column({ name: 'token_hash', type: 'char', length: 64 })
  tokenHash!: string;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt!: Date;

  @Column({ name: 'rotated_at', type: 'timestamptz', nullable: true })
  rotatedAt!: Date | null;

  @Column({ name: 'revoked_at', type: 'timestamptz', nullable: true })
  revokedAt!: Date | null;

  @Column({ name: 'revoked_reason', type: 'varchar', length: 64, nullable: true })
  revokedReason!: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  ip!: string | null;

  @Column({ name: 'user_agent', type: 'varchar', length: 512, nullable: true })
  userAgent!: string | null;

  @Column({ name: 'created_at', type: 'timestamptz', default: () => 'now()' })
  createdAt!: Date;
}
