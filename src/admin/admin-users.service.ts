import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { hash as argonHash } from '@node-rs/argon2';
import { Repository } from 'typeorm';
import { AppException } from '../common/errors/app-exception';
import { ErrorCode } from '../common/errors/error-codes';
import { AccountStatus, AdminRole, SubjectType } from '../common/auth/auth.constants';
import { AuditService } from '../audit/audit.service';
import { AdminUserEntity } from '../auth/entities/admin-user.entity';

@Injectable()
export class AdminUsersService {
  constructor(
    @InjectRepository(AdminUserEntity) private readonly repo: Repository<AdminUserEntity>,
    private readonly audit: AuditService,
  ) {}

  private toSummary(a: AdminUserEntity) {
    return {
      id: a.id,
      email: a.email,
      role: a.role,
      status: a.status,
      mustChangePassword: a.mustChangePassword,
      lastLoginAt: a.lastLoginAt,
      createdAt: a.createdAt,
    };
  }

  async list() {
    const items = await this.repo.find({ order: { createdAt: 'DESC' } });
    return items.map((a) => this.toSummary(a));
  }

  async create(input: { email: string; password: string; role: AdminRole }) {
    const email = input.email.toLowerCase();
    const exists = await this.repo.findOne({ where: { email } });
    if (exists) {
      throw new AppException(ErrorCode.EMAIL_TAKEN, {
        message: 'An admin with this email exists.',
      });
    }
    const passwordHash = await argonHash(input.password);
    const admin = this.repo.create({
      email,
      passwordHash,
      role: input.role,
      status: AccountStatus.ACTIVE,
      mustChangePassword: true, // admin-created accounts must reset on first login
    });
    const saved = await this.repo.save(admin);

    await this.audit.log({
      action: 'admin.create',
      actorType: SubjectType.ADMIN,
      entityType: 'admin_user',
      entityId: saved.id,
      after: { email: saved.email, role: saved.role, status: saved.status },
    });

    return this.toSummary(saved);
  }

  async update(id: string, input: { role?: AdminRole; status?: AccountStatus }) {
    const admin = await this.repo.findOne({ where: { id } });
    if (!admin) throw AppException.notFound('Admin not found.');

    const before = { role: admin.role, status: admin.status };
    if (input.role) admin.role = input.role;
    if (input.status) admin.status = input.status;
    const saved = await this.repo.save(admin);

    await this.audit.log({
      action: 'admin.update',
      actorType: SubjectType.ADMIN,
      entityType: 'admin_user',
      entityId: saved.id,
      before,
      after: { role: saved.role, status: saved.status },
    });

    return this.toSummary(saved);
  }
}
