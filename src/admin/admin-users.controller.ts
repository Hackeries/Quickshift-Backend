import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthAudience, AdminRole } from '../common/auth/auth.constants';
import { Audience, Roles } from '../common/auth/auth.decorators';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { RolesGuard } from '../common/auth/roles.guard';
import { CreateAdminDto } from '../auth/dto/create-admin.dto';
import { UpdateAdminDto } from '../auth/dto/update-admin.dto';
import { AdminUsersService } from './admin-users.service';

/**
 * Admin management — Super Admin only. This is a concrete instance of the §3 RBAC boundary:
 * an Ops or Finance token is rejected here at the API by RolesGuard, not merely hidden.
 */
@ApiTags('admin: admins')
@ApiBearerAuth()
@Controller('admin/admins')
@UseGuards(JwtAuthGuard, RolesGuard)
@Audience(AuthAudience.ADMIN)
@Roles(AdminRole.SUPER_ADMIN)
export class AdminUsersController {
  constructor(private readonly service: AdminUsersService) {}

  @Get()
  @ApiOperation({ summary: 'List admin users.' })
  list() {
    return this.service.list();
  }

  @Post()
  @ApiOperation({ summary: 'Create an admin user (audited).' })
  create(@Body() dto: CreateAdminDto) {
    return this.service.create(dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update an admin user role/status (audited).' })
  update(@Param('id') id: string, @Body() dto: UpdateAdminDto) {
    return this.service.update(id, dto);
  }
}
