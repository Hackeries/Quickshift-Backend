import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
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
import { CreateQuotationDto } from '../dto/create-quotation.dto';
import { QuotationService } from '../services/quotation.service';

/** Customer-facing quotation flow (§4.1a — Machine Shifting and other quotation categories). */
@ApiTags('quotations')
@ApiBearerAuth()
@Controller('quotations')
@UseGuards(JwtAuthGuard, RolesGuard)
@Audience(AuthAudience.APP)
@Roles(AppRole.CUSTOMER)
export class QuotationController {
  constructor(private readonly quotations: QuotationService) {}

  @Post()
  @ApiOperation({ summary: 'Request a manual quotation.' })
  request(@CurrentPrincipal() p: AuthPrincipal, @Body() dto: CreateQuotationDto) {
    return this.quotations.request(p.subjectId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List my quotations.' })
  mine(@CurrentPrincipal() p: AuthPrincipal) {
    return this.quotations.listForCustomer(p.subjectId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get one of my quotations.' })
  get(@CurrentPrincipal() p: AuthPrincipal, @Param('id') id: string) {
    return this.quotations.getForCustomer(p.subjectId, id);
  }

  @Post(':id/accept')
  @ApiOperation({ summary: 'Accept a quoted price → creates a booking.' })
  accept(@CurrentPrincipal() p: AuthPrincipal, @Param('id') id: string) {
    return this.quotations.accept(p.subjectId, id);
  }

  @Post(':id/reject')
  @ApiOperation({ summary: 'Reject a quotation.' })
  reject(@CurrentPrincipal() p: AuthPrincipal, @Param('id') id: string) {
    return this.quotations.reject(id, p.subjectId, p.subjectId);
  }
}
