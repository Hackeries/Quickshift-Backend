import { Body, Controller, Delete, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthAudience } from '../../common/auth/auth.constants';
import { Audience, CurrentPrincipal, AuthPrincipal } from '../../common/auth/auth.decorators';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard';
import { RolesGuard } from '../../common/auth/roles.guard';
import { RegisterDeviceDto } from '../dto/register-device.dto';
import { NotificationService } from '../services/notification.service';

/** Device token registration for push notifications (app users). */
@ApiTags('devices')
@ApiBearerAuth()
@Controller('devices')
@UseGuards(JwtAuthGuard, RolesGuard)
@Audience(AuthAudience.APP)
export class DeviceController {
  constructor(private readonly notifications: NotificationService) {}

  @Post()
  @ApiOperation({ summary: 'Register this device for push notifications.' })
  register(@CurrentPrincipal() p: AuthPrincipal, @Body() dto: RegisterDeviceDto) {
    return this.notifications.register(p.subjectId, dto.platform, dto.token);
  }

  @Delete(':token')
  @ApiOperation({ summary: 'Unregister a device token.' })
  unregister(@Param('token') token: string) {
    return this.notifications.unregister(token);
  }
}
