import { Body, Controller, Get, Param, Post, Put, UseGuards } from '@nestjs/common';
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
import { CreatePricingVersionDto } from '../dto/pricing-version.dto';
import { UpsertVehicleRatesDto } from '../dto/vehicle-rate.dto';
import { QuoteRequestDto } from '../dto/quote.dto';
import { PricingService } from '../services/pricing.service';
import { QuoteService } from '../services/quote.service';

/**
 * Pricing administration. Reads: any admin. Writes/publish: Super Admin only (Ops/Finance
 * cannot change pricing — the §3 boundary). A published version is immutable.
 */
@ApiTags('admin: pricing')
@ApiBearerAuth()
@Controller('admin/pricing')
@UseGuards(JwtAuthGuard, RolesGuard)
@Audience(AuthAudience.ADMIN)
export class PricingAdminController {
  constructor(
    private readonly pricing: PricingService,
    private readonly quotes: QuoteService,
  ) {}

  @Get('versions')
  @ApiOperation({ summary: 'List pricing versions.' })
  listVersions() {
    return this.pricing.listVersions();
  }

  @Get('versions/:id')
  @ApiOperation({ summary: 'Get a pricing version with its rate cards.' })
  getVersion(@Param('id') id: string) {
    return this.pricing.getVersionWithRates(id);
  }

  @Post('versions')
  @Roles(AdminRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Create a draft pricing version.' })
  createDraft(@Body() dto: CreatePricingVersionDto) {
    return this.pricing.createDraft(dto.notes);
  }

  @Put('versions/:id/rates')
  @Roles(AdminRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Upsert per-vehicle rate cards on a draft version.' })
  upsertRates(@Param('id') id: string, @Body() dto: UpsertVehicleRatesDto) {
    return this.pricing.upsertRates(id, dto.rates);
  }

  @Post('versions/:id/publish')
  @Roles(AdminRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Publish a draft (freezes it; archives the previous published).' })
  publish(@Param('id') id: string, @CurrentPrincipal() principal: AuthPrincipal) {
    return this.pricing.publish(id, principal.subjectId);
  }

  @Post('simulate')
  @ApiOperation({ summary: 'Fare simulator — full breakdown including commission.' })
  simulate(@Body() dto: QuoteRequestDto) {
    return this.quotes.simulate(dto);
  }
}
