import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthAudience, AdminRole } from '../../common/auth/auth.constants';
import { Audience, Roles } from '../../common/auth/auth.decorators';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard';
import { RolesGuard } from '../../common/auth/roles.guard';
import { CreateVehicleTypeDto, UpdateVehicleTypeDto } from '../dto/vehicle-type.dto';
import { VehicleTypeService } from '../services/vehicle-type.service';

/**
 * Admin management of vehicle types. Reads: any admin role. Writes: Super Admin only
 * (Ops/Support is read-only on catalog — the §3 boundary). All writes are audited.
 */
@ApiTags('admin: vehicle-types')
@ApiBearerAuth()
@Controller('admin/vehicle-types')
@UseGuards(JwtAuthGuard, RolesGuard)
@Audience(AuthAudience.ADMIN)
export class VehicleTypesAdminController {
  constructor(private readonly service: VehicleTypeService) {}

  @Get()
  @ApiOperation({ summary: 'List vehicle types (including inactive).' })
  list() {
    return this.service.list({ includeInactive: true });
  }

  @Post()
  @Roles(AdminRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Create a vehicle type (crane/enclosed/flatbed/dimensions settable).' })
  create(@Body() dto: CreateVehicleTypeDto) {
    return this.service.create(dto);
  }

  @Patch(':id')
  @Roles(AdminRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Update a vehicle type (all attributes editable).' })
  update(@Param('id') id: string, @Body() dto: UpdateVehicleTypeDto) {
    return this.service.update(id, dto);
  }

  @Delete(':id')
  @Roles(AdminRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Deactivate a vehicle type (soft; never hard-deleted).' })
  deactivate(@Param('id') id: string) {
    return this.service.deactivate(id);
  }
}
