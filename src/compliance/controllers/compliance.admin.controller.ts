import { Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthAudience, AdminRole } from '../../common/auth/auth.constants';
import { Audience, Roles } from '../../common/auth/auth.decorators';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard';
import { RolesGuard } from '../../common/auth/roles.guard';
import { InvoiceService } from '../services/invoice.service';
import { ComplianceService } from '../services/compliance.service';

/** Admin compliance: list invoices, inspect a booking's e-way record, recover invoice generation. */
@ApiTags('admin: compliance')
@ApiBearerAuth()
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Audience(AuthAudience.ADMIN)
export class ComplianceAdminController {
  constructor(
    private readonly invoices: InvoiceService,
    private readonly compliance: ComplianceService,
  ) {}

  @Get('invoices')
  @ApiOperation({ summary: 'List invoices (optionally by customer).' })
  list(@Query('customerId') customerId?: string) {
    return this.invoices.list(customerId);
  }

  @Get('bookings/:bookingId/eway')
  @ApiOperation({ summary: "A booking's e-way bill record." })
  async eway(@Param('bookingId') bookingId: string) {
    return this.compliance.getEway(bookingId);
  }

  @Post('bookings/:bookingId/invoice')
  @Roles(AdminRole.SUPER_ADMIN, AdminRole.FINANCE)
  @ApiOperation({ summary: 'Generate/recover the GST invoice for a booking.' })
  async invoice(@Param('bookingId') bookingId: string) {
    return this.invoices.generateForBooking(bookingId);
  }
}
