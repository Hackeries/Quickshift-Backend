import { Body, Controller, Get, Patch, Post, UseGuards } from '@nestjs/common';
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
import { UpsertDriverProfileDto } from '../dto/driver-profile.dto';
import { UpdateDriverLocationDto } from '../dto/driver-location.dto';
import { SetAvailabilityDto } from '../dto/availability.dto';
import { DriverService } from '../services/driver.service';
import { DispatchService } from '../services/dispatch.service';
import { DispatchOfferStatus } from '../dispatch.enums';

/** Driver self-service (app audience, driver role): profile, availability, location, offers. */
@ApiTags('driver')
@ApiBearerAuth()
@Controller('drivers/me')
@UseGuards(JwtAuthGuard, RolesGuard)
@Audience(AuthAudience.APP)
@Roles(AppRole.DRIVER)
export class DriverController {
  constructor(
    private readonly drivers: DriverService,
    private readonly dispatch: DispatchService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Get my driver profile.' })
  me(@CurrentPrincipal() p: AuthPrincipal) {
    return this.drivers.getByUserId(p.subjectId);
  }

  @Post()
  @ApiOperation({ summary: 'Create/update my driver profile.' })
  upsert(@CurrentPrincipal() p: AuthPrincipal, @Body() dto: UpsertDriverProfileDto) {
    return this.drivers.upsert(p.subjectId, dto);
  }

  @Patch('availability')
  @ApiOperation({ summary: 'Go online (available) or offline.' })
  availability(@CurrentPrincipal() p: AuthPrincipal, @Body() dto: SetAvailabilityDto) {
    return this.drivers.setAvailability(p.subjectId, dto.availability);
  }

  @Post('location')
  @ApiOperation({ summary: 'Update my current location.' })
  async location(@CurrentPrincipal() p: AuthPrincipal, @Body() dto: UpdateDriverLocationDto) {
    await this.drivers.updateLocation(p.subjectId, dto);
    return { ok: true };
  }

  @Get('offers')
  @ApiOperation({ summary: 'My pending dispatch offers.' })
  async offers(@CurrentPrincipal() p: AuthPrincipal) {
    const driver = await this.drivers.getByUserId(p.subjectId);
    return this.dispatch.listOffersForDriver(driver.id, [DispatchOfferStatus.OFFERED]);
  }
}
