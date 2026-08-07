import { Controller, Param, Post, UseGuards } from '@nestjs/common';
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
import { DispatchService } from '../services/dispatch.service';

/** Driver responses to dispatch offers. Accept is atomic — first driver wins. */
@ApiTags('driver: dispatch')
@ApiBearerAuth()
@Controller('drivers/offers')
@UseGuards(JwtAuthGuard, RolesGuard)
@Audience(AuthAudience.APP)
@Roles(AppRole.DRIVER)
export class DispatchController {
  constructor(private readonly dispatch: DispatchService) {}

  @Post(':id/accept')
  @ApiOperation({ summary: 'Accept a dispatch offer (first driver to accept wins).' })
  accept(@CurrentPrincipal() p: AuthPrincipal, @Param('id') id: string) {
    return this.dispatch.accept(p.subjectId, id);
  }

  @Post(':id/reject')
  @ApiOperation({ summary: 'Reject a dispatch offer (re-offers to the next driver).' })
  async reject(@CurrentPrincipal() p: AuthPrincipal, @Param('id') id: string) {
    await this.dispatch.reject(p.subjectId, id);
    return { ok: true };
  }
}
