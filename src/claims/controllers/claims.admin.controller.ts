import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthAudience, AdminRole } from '../../common/auth/auth.constants';
import {
  Audience,
  CurrentPrincipal,
  Roles,
  AuthPrincipal,
} from '../../common/auth/auth.decorators';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard';
import { RolesGuard } from '../../common/auth/roles.guard';
import { ResolveClaimDto } from '../dto/resolve-claim.dto';
import { ClaimService } from '../services/claim.service';
import { ClaimStatus } from '../claims.enums';

/** Admin claims review/resolution. Resolution (which may charge the driver) is Ops/Super. */
@ApiTags('admin: claims')
@ApiBearerAuth()
@Controller('admin/claims')
@UseGuards(JwtAuthGuard, RolesGuard)
@Audience(AuthAudience.ADMIN)
export class ClaimsAdminController {
  constructor(private readonly claims: ClaimService) {}

  @Get()
  @ApiOperation({ summary: 'List claims (optionally by status).' })
  list(@Query('status') status?: ClaimStatus) {
    return this.claims.list(status);
  }

  @Post(':id/review')
  @Roles(AdminRole.SUPER_ADMIN, AdminRole.OPS)
  @ApiOperation({ summary: 'Move a filed claim into review.' })
  review(@Param('id') id: string, @CurrentPrincipal() p: AuthPrincipal) {
    return this.claims.startReview(id, p.subjectId);
  }

  @Post(':id/resolve')
  @Roles(AdminRole.SUPER_ADMIN, AdminRole.OPS)
  @ApiOperation({ summary: 'Approve/reject a claim (approval may charge the driver wallet).' })
  resolve(
    @Param('id') id: string,
    @Body() dto: ResolveClaimDto,
    @CurrentPrincipal() p: AuthPrincipal,
  ) {
    return this.claims.resolve(id, p.subjectId, dto);
  }
}
