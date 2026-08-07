import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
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
import { FileClaimDto } from '../dto/file-claim.dto';
import { ClaimService } from '../services/claim.service';

/** Customer-facing claims: file and track. */
@ApiTags('claims')
@ApiBearerAuth()
@Controller('claims')
@UseGuards(JwtAuthGuard, RolesGuard)
@Audience(AuthAudience.APP)
@Roles(AppRole.CUSTOMER)
export class ClaimsController {
  constructor(private readonly claims: ClaimService) {}

  @Post()
  @ApiOperation({ summary: 'File a claim against a booking (capped at declared goods value).' })
  file(@CurrentPrincipal() p: AuthPrincipal, @Body() dto: FileClaimDto) {
    return this.claims.file(p.subjectId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List my claims.' })
  mine(@CurrentPrincipal() p: AuthPrincipal) {
    return this.claims.listForCustomer(p.subjectId);
  }
}
