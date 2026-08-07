import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthPrincipal, CurrentPrincipal } from '../../common/auth/auth.decorators';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard';

@ApiTags('auth: me')
@ApiBearerAuth()
@Controller('auth/me')
@UseGuards(JwtAuthGuard)
export class MeController {
  @Get()
  @ApiOperation({ summary: 'Return the currently authenticated principal (app or admin).' })
  me(@CurrentPrincipal() principal: AuthPrincipal) {
    return {
      subjectId: principal.subjectId,
      subjectType: principal.subjectType,
      role: principal.role,
      audience: principal.audience,
    };
  }
}
