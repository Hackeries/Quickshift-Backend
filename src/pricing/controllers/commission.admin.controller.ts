import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthAudience, AdminRole } from '../../common/auth/auth.constants';
import { Audience, Roles } from '../../common/auth/auth.decorators';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard';
import { RolesGuard } from '../../common/auth/roles.guard';
import { UpsertCommissionRuleDto } from '../dto/commission-rule.dto';
import { CommissionService } from '../services/commission.service';

@ApiTags('admin: commission')
@ApiBearerAuth()
@Controller('admin/commission-rules')
@UseGuards(JwtAuthGuard, RolesGuard)
@Audience(AuthAudience.ADMIN)
export class CommissionAdminController {
  constructor(private readonly service: CommissionService) {}

  @Get()
  @ApiOperation({ summary: 'List commission rules by category.' })
  list() {
    return this.service.list();
  }

  @Put()
  @Roles(AdminRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Upsert a category commission rule.' })
  upsert(@Body() dto: UpsertCommissionRuleDto) {
    return this.service.upsert(dto);
  }
}
