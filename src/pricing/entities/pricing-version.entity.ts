import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../../common/database/base.entity';
import { PricingVersionStatus } from '../pricing.enums';

/**
 * An immutable pricing version (§4.1, §4.5). A DRAFT is editable; PUBLISHING freezes it and
 * archives the previous published version. Exactly one version is published (active) at a
 * time. Quotes snapshot the version id they were priced against (consumed in M5).
 */
@Entity({ name: 'pricing_versions' })
export class PricingVersionEntity extends BaseEntity {
  @Column({ name: 'version_number', type: 'int' })
  versionNumber!: number;

  @Column({ type: 'varchar', length: 16, default: PricingVersionStatus.DRAFT })
  status!: PricingVersionStatus;

  @Column({ type: 'text', nullable: true })
  notes!: string | null;

  @Column({ name: 'published_at', type: 'timestamptz', nullable: true })
  publishedAt!: Date | null;

  @Column({ name: 'published_by', type: 'uuid', nullable: true })
  publishedBy!: string | null;
}
