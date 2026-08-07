import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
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
import { ReviewKycDto } from '../dto/review-kyc.dto';
import { KycService } from '../services/kyc.service';

/** Admin KYC review. Verifying/rejecting drives the driver's is_verified flag. */
@ApiTags('admin: kyc')
@ApiBearerAuth()
@Controller('admin/kyc')
@UseGuards(JwtAuthGuard, RolesGuard)
@Audience(AuthAudience.ADMIN)
export class KycAdminController {
  constructor(private readonly kyc: KycService) {}

  @Get('documents/pending')
  @ApiOperation({ summary: 'List KYC documents awaiting review.' })
  pending() {
    return this.kyc.listPending();
  }

  @Get('drivers/:driverId/documents')
  @ApiOperation({ summary: "A driver's KYC documents." })
  forDriver(@Param('driverId') driverId: string) {
    return this.kyc.listForDriverId(driverId);
  }

  @Post('documents/:id/review')
  @Roles(AdminRole.SUPER_ADMIN, AdminRole.OPS)
  @ApiOperation({ summary: 'Verify or reject a KYC document.' })
  review(@Param('id') id: string, @Body() dto: ReviewKycDto, @CurrentPrincipal() p: AuthPrincipal) {
    return this.kyc.review(id, p.subjectId, dto);
  }

  @Post('run-expiry-sweep')
  @Roles(AdminRole.SUPER_ADMIN, AdminRole.OPS)
  @ApiOperation({ summary: 'Manually trigger the KYC document-expiry sweep (also runs nightly).' })
  sweep() {
    return this.kyc.runExpirySweep();
  }
}
