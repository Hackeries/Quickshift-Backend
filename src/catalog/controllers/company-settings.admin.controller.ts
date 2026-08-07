import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthAudience, AdminRole } from '../../common/auth/auth.constants';
import { Audience, Roles } from '../../common/auth/auth.decorators';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard';
import { RolesGuard } from '../../common/auth/roles.guard';
import { UpdateCompanySettingsDto } from '../dto/company-settings.dto';
import { CompanySettingsService } from '../services/company-settings.service';

@ApiTags('admin: company-settings')
@ApiBearerAuth()
@Controller('admin/company-settings')
@UseGuards(JwtAuthGuard, RolesGuard)
@Audience(AuthAudience.ADMIN)
export class CompanySettingsAdminController {
  constructor(private readonly service: CompanySettingsService) {}

  @Get()
  @ApiOperation({ summary: 'Get company legal settings.' })
  get() {
    return this.service.get();
  }

  @Put()
  @Roles(AdminRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Update company legal settings (invoicing).' })
  update(@Body() dto: UpdateCompanySettingsDto) {
    return this.service.update(dto);
  }
}
