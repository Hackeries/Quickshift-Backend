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
import { BookingService } from '../../booking/services/booking.service';
import { ComplianceService } from '../services/compliance.service';
import { InvoiceService } from '../services/invoice.service';
import { RecordPermitDto, RecordEwayDto } from '../dto/compliance.dto';
import { EwayBillSource } from '../compliance.enums';

/** Customer-facing compliance: permit, e-way bill, status, and the tax invoice. */
@ApiTags('compliance')
@ApiBearerAuth()
@Controller('bookings/:id')
@UseGuards(JwtAuthGuard, RolesGuard)
@Audience(AuthAudience.APP)
@Roles(AppRole.CUSTOMER)
export class ComplianceController {
  constructor(
    private readonly bookings: BookingService,
    private readonly compliance: ComplianceService,
    private readonly invoices: InvoiceService,
  ) {}

  @Get('compliance')
  @ApiOperation({ summary: 'Compliance status for the booking (permit + e-way, dispatch gating).' })
  async status(@CurrentPrincipal() p: AuthPrincipal, @Param('id') id: string) {
    const booking = await this.bookings.getForCustomer(p.subjectId, id);
    return this.compliance.status(booking);
  }

  @Post('permit')
  @ApiOperation({ summary: 'Record the mining/transit permit for a regulated material.' })
  async permit(
    @CurrentPrincipal() p: AuthPrincipal,
    @Param('id') id: string,
    @Body() dto: RecordPermitDto,
  ) {
    const booking = await this.bookings.getForCustomer(p.subjectId, id);
    await this.compliance.recordPermit(booking, dto.permitNumber, dto.permitDocKey);
    return this.compliance.status(booking);
  }

  @Post('eway')
  @ApiOperation({ summary: 'Record a consignor-provided e-way bill number.' })
  async eway(
    @CurrentPrincipal() p: AuthPrincipal,
    @Param('id') id: string,
    @Body() dto: RecordEwayDto,
  ) {
    const booking = await this.bookings.getForCustomer(p.subjectId, id);
    const distanceKm = Number(booking.distanceKm ?? 0);
    await this.compliance.recordEwayNumber(
      booking,
      dto.ewbNumber,
      EwayBillSource.CONSIGNOR_PROVIDED,
      distanceKm,
    );
    return this.compliance.status(booking);
  }

  @Get('invoice')
  @ApiOperation({ summary: 'Get the GST tax invoice for the booking.' })
  async invoice(@CurrentPrincipal() p: AuthPrincipal, @Param('id') id: string) {
    await this.bookings.getForCustomer(p.subjectId, id); // ownership check
    return this.invoices.getByBooking(id);
  }
}
