import { Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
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
import { DriverBookingService } from '../services/driver-booking.service';

/** Driver trip-progress: advance an assigned booking through the delivery lifecycle. */
@ApiTags('driver: trips')
@ApiBearerAuth()
@Controller('drivers/me/bookings')
@UseGuards(JwtAuthGuard, RolesGuard)
@Audience(AuthAudience.APP)
@Roles(AppRole.DRIVER)
export class DriverBookingController {
  constructor(private readonly service: DriverBookingService) {}

  @Get()
  @ApiOperation({ summary: 'List bookings assigned to me.' })
  list(@CurrentPrincipal() p: AuthPrincipal) {
    return this.service.listAssigned(p.subjectId);
  }

  @Post(':id/dispatch')
  @ApiOperation({ summary: 'Start the trip: en route to pickup (assigned → dispatched).' })
  dispatch(@CurrentPrincipal() p: AuthPrincipal, @Param('id') id: string) {
    return this.service.dispatch(p.subjectId, id);
  }

  @Post(':id/pickup')
  @ApiOperation({ summary: 'Confirm pickup (dispatched → in_transit).' })
  pickup(@CurrentPrincipal() p: AuthPrincipal, @Param('id') id: string) {
    return this.service.pickup(p.subjectId, id);
  }

  @Post(':id/deliver')
  @ApiOperation({ summary: 'Confirm delivery (in_transit → delivered; triggers settlement).' })
  deliver(@CurrentPrincipal() p: AuthPrincipal, @Param('id') id: string) {
    return this.service.deliver(p.subjectId, id);
  }
}
