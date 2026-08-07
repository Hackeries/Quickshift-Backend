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
import { SubmitKycDto } from '../dto/submit-kyc.dto';
import { KycService } from '../services/kyc.service';

/** Driver KYC document submission. */
@ApiTags('driver: kyc')
@ApiBearerAuth()
@Controller('drivers/me/kyc')
@UseGuards(JwtAuthGuard, RolesGuard)
@Audience(AuthAudience.APP)
@Roles(AppRole.DRIVER)
export class KycController {
  constructor(private readonly kyc: KycService) {}

  @Get('documents')
  @ApiOperation({ summary: 'List my submitted KYC documents.' })
  list(@CurrentPrincipal() p: AuthPrincipal) {
    return this.kyc.listForDriver(p.subjectId);
  }

  @Post('documents')
  @ApiOperation({ summary: 'Submit (or resubmit) a KYC document.' })
  submit(@CurrentPrincipal() p: AuthPrincipal, @Body() dto: SubmitKycDto) {
    return this.kyc.submit(p.subjectId, dto);
  }
}
