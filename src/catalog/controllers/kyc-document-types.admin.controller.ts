import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthAudience, AdminRole } from '../../common/auth/auth.constants';
import { Audience, Roles } from '../../common/auth/auth.decorators';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard';
import { RolesGuard } from '../../common/auth/roles.guard';
import { CreateKycDocumentTypeDto, UpdateKycDocumentTypeDto } from '../dto/kyc-document-type.dto';
import { KycDocumentTypeService } from '../services/kyc-document-type.service';

@ApiTags('admin: kyc-document-types')
@ApiBearerAuth()
@Controller('admin/kyc-document-types')
@UseGuards(JwtAuthGuard, RolesGuard)
@Audience(AuthAudience.ADMIN)
export class KycDocumentTypesAdminController {
  constructor(private readonly service: KycDocumentTypeService) {}

  @Get()
  @ApiOperation({ summary: 'List KYC document types (including inactive).' })
  list() {
    return this.service.list({ includeInactive: true });
  }

  @Post()
  @Roles(AdminRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Create a KYC document type (with suspend_on_expiry).' })
  create(@Body() dto: CreateKycDocumentTypeDto) {
    return this.service.create(dto);
  }

  @Patch(':id')
  @Roles(AdminRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Update a KYC document type.' })
  update(@Param('id') id: string, @Body() dto: UpdateKycDocumentTypeDto) {
    return this.service.update(id, dto);
  }

  @Delete(':id')
  @Roles(AdminRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Deactivate a KYC document type (soft).' })
  deactivate(@Param('id') id: string) {
    return this.service.deactivate(id);
  }
}
