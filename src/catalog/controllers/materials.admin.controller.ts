import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthAudience, AdminRole } from '../../common/auth/auth.constants';
import { Audience, Roles } from '../../common/auth/auth.decorators';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard';
import { RolesGuard } from '../../common/auth/roles.guard';
import { CreateMaterialDto, UpdateMaterialDto } from '../dto/material.dto';
import { MaterialService } from '../services/material.service';

@ApiTags('admin: materials')
@ApiBearerAuth()
@Controller('admin/materials')
@UseGuards(JwtAuthGuard, RolesGuard)
@Audience(AuthAudience.ADMIN)
export class MaterialsAdminController {
  constructor(private readonly service: MaterialService) {}

  @Get()
  @ApiOperation({ summary: 'List materials (including inactive).' })
  list() {
    return this.service.list({ includeInactive: true });
  }

  @Get(':id/compatible-vehicles')
  @ApiOperation({ summary: 'Compute compatible vehicles for a material (§4.2).' })
  compatible(@Param('id') id: string) {
    return this.service.compatibleVehicles(id);
  }

  @Post()
  @Roles(AdminRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Create a material with handling flags.' })
  create(@Body() dto: CreateMaterialDto) {
    return this.service.create(dto);
  }

  @Patch(':id')
  @Roles(AdminRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Update a material.' })
  update(@Param('id') id: string, @Body() dto: UpdateMaterialDto) {
    return this.service.update(id, dto);
  }

  @Delete(':id')
  @Roles(AdminRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Deactivate a material (soft).' })
  deactivate(@Param('id') id: string) {
    return this.service.deactivate(id);
  }
}
