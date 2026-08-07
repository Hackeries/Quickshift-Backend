import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AppRole, AuthAudience } from '../../common/auth/auth.constants';
import {
  Audience,
  CurrentPrincipal,
  Roles,
  AuthPrincipal,
} from '../../common/auth/auth.decorators';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard';
import { RolesGuard } from '../../common/auth/roles.guard';
import { UpsertVehicleDto } from '../dto/vehicle.dto';
import { FleetService } from '../services/fleet.service';

/** Driver fleet: the driver's own vehicles. */
@ApiTags('driver: fleet')
@ApiBearerAuth()
@Controller('drivers/me/vehicles')
@UseGuards(JwtAuthGuard, RolesGuard)
@Audience(AuthAudience.APP)
@Roles(AppRole.DRIVER)
export class FleetController {
  constructor(private readonly fleet: FleetService) {}

  @Get()
  @ApiOperation({ summary: 'List my vehicles.' })
  list(@CurrentPrincipal() p: AuthPrincipal) {
    return this.fleet.list(p.subjectId);
  }

  @Post()
  @ApiOperation({ summary: 'Add a vehicle.' })
  add(@CurrentPrincipal() p: AuthPrincipal, @Body() dto: UpsertVehicleDto) {
    return this.fleet.add(p.subjectId, dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a vehicle.' })
  update(
    @CurrentPrincipal() p: AuthPrincipal,
    @Param('id') id: string,
    @Body() dto: UpsertVehicleDto,
  ) {
    return this.fleet.update(p.subjectId, id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Remove a vehicle.' })
  remove(@CurrentPrincipal() p: AuthPrincipal, @Param('id') id: string) {
    return this.fleet.remove(p.subjectId, id);
  }
}
