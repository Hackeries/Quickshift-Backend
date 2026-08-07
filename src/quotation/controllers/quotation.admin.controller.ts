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
import { ProvideQuoteDto } from '../dto/provide-quote.dto';
import { QuotationService } from '../services/quotation.service';
import { QuotationStatus } from '../quotation.enums';

/** Admin/Ops quotation pricing. */
@ApiTags('admin: quotations')
@ApiBearerAuth()
@Controller('admin/quotations')
@UseGuards(JwtAuthGuard, RolesGuard)
@Audience(AuthAudience.ADMIN)
export class QuotationAdminController {
  constructor(private readonly quotations: QuotationService) {}

  @Get()
  @ApiOperation({ summary: 'List quotations (optionally by status).' })
  list(@Query('status') status?: QuotationStatus) {
    return this.quotations.list(status);
  }

  @Post(':id/quote')
  @Roles(AdminRole.SUPER_ADMIN, AdminRole.OPS)
  @ApiOperation({ summary: 'Provide a price for a requested quotation.' })
  quote(
    @Param('id') id: string,
    @Body() dto: ProvideQuoteDto,
    @CurrentPrincipal() p: AuthPrincipal,
  ) {
    return this.quotations.provideQuote(id, p.subjectId, dto);
  }

  @Post(':id/reject')
  @Roles(AdminRole.SUPER_ADMIN, AdminRole.OPS)
  @ApiOperation({ summary: 'Reject a quotation.' })
  reject(@Param('id') id: string, @CurrentPrincipal() p: AuthPrincipal) {
    return this.quotations.reject(id, p.subjectId);
  }
}
