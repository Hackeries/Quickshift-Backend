import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthAudience, AdminRole } from '../../common/auth/auth.constants';
import { Audience, Roles } from '../../common/auth/auth.decorators';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard';
import { RolesGuard } from '../../common/auth/roles.guard';
import { CreateServiceCityDto, UpdateServiceCityDto } from '../dto/service-city.dto';
import { ServiceCityService } from '../services/service-city.service';

@ApiTags('admin: service-cities')
@ApiBearerAuth()
@Controller('admin/service-cities')
@UseGuards(JwtAuthGuard, RolesGuard)
@Audience(AuthAudience.ADMIN)
export class ServiceCitiesAdminController {
  constructor(private readonly service: ServiceCityService) {}

  @Get()
  @ApiOperation({ summary: 'List service cities (including inactive).' })
  list() {
    return this.service.list({ includeInactive: true });
  }

  @Post()
  @Roles(AdminRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Create a service city with geofence.' })
  create(@Body() dto: CreateServiceCityDto) {
    return this.service.create(dto);
  }

  @Patch(':id')
  @Roles(AdminRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Update a service city.' })
  update(@Param('id') id: string, @Body() dto: UpdateServiceCityDto) {
    return this.service.update(id, dto);
  }

  @Delete(':id')
  @Roles(AdminRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Deactivate a service city (soft).' })
  deactivate(@Param('id') id: string) {
    return this.service.deactivate(id);
  }
}
