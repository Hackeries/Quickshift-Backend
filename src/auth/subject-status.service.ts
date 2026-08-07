import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AccountStatus, AnyRole, SubjectType } from '../common/auth/auth.constants';
import { AdminUserEntity } from './entities/admin-user.entity';
import { UserEntity } from './entities/user.entity';

export interface ResolvedSubject {
  role: AnyRole;
  status: AccountStatus;
}

/**
 * Resolves the *current* role and status for a token's subject on each authenticated
 * request. This is why a suspended driver holding a still-valid access token is stopped at
 * the guard, and why a role change takes effect immediately rather than waiting for token
 * expiry — the DB is authoritative, not the token claim.
 */
@Injectable()
export class SubjectStatusService {
  constructor(
    @InjectRepository(UserEntity) private readonly users: Repository<UserEntity>,
    @InjectRepository(AdminUserEntity) private readonly admins: Repository<AdminUserEntity>,
  ) {}

  async resolve(subjectType: SubjectType, subjectId: string): Promise<ResolvedSubject | null> {
    if (subjectType === SubjectType.USER) {
      const u = await this.users.findOne({ where: { id: subjectId } });
      return u ? { role: u.role, status: u.status } : null;
    }
    if (subjectType === SubjectType.ADMIN) {
      const a = await this.admins.findOne({ where: { id: subjectId } });
      return a ? { role: a.role, status: a.status } : null;
    }
    return null;
  }
}
