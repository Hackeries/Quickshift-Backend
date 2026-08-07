import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AppException } from '../../common/errors/app-exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { AccountStatus, AppRole } from '../../common/auth/auth.constants';
import { UserEntity } from '../entities/user.entity';

@Injectable()
export class UserService {
  constructor(@InjectRepository(UserEntity) private readonly repo: Repository<UserEntity>) {}

  /**
   * Find the user for a verified phone, or create one. One role per phone for MVP:
   *   - New phone: `requestedRole` is required and the user is created with it.
   *   - Existing phone: logs in with its existing role. If a role was requested and it
   *     conflicts, we reject (ROLE_CONFLICT) so the wrong app can't silently re-home a user.
   */
  async findOrCreateByPhone(
    phone: string,
    providerUid: string,
    requestedRole?: AppRole,
  ): Promise<UserEntity> {
    const existing = await this.repo.findOne({ where: { phone } });
    if (existing) {
      if (requestedRole && requestedRole !== existing.role) {
        throw new AppException(ErrorCode.ROLE_CONFLICT, {
          message: 'This phone is already registered under a different role.',
          details: { existingRole: existing.role, requestedRole },
        });
      }
      // Keep provider uid fresh (e.g. if the identity provider rotated it).
      if (existing.providerUid !== providerUid) {
        existing.providerUid = providerUid;
        await this.repo.save(existing);
      }
      return existing;
    }

    if (!requestedRole) {
      throw AppException.validation('A role (customer or driver) is required for first login.', {
        field: 'role',
      });
    }

    const user = this.repo.create({
      phone,
      providerUid,
      role: requestedRole,
      status: AccountStatus.ACTIVE,
    });
    return this.repo.save(user);
  }

  async markLogin(userId: string): Promise<void> {
    await this.repo.update({ id: userId }, { lastLoginAt: new Date() });
  }
}
