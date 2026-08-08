import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AuthAudience, AdminRole } from '../../common/auth/auth.constants';
import {
  Audience,
  CurrentPrincipal,
  Roles,
  AuthPrincipal,
} from '../../common/auth/auth.decorators';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard';
import { RolesGuard } from '../../common/auth/roles.guard';
import { Idempotent } from '../../common/idempotency/idempotent.decorator';
import { AdminBookingReadService } from '../services/admin-booking-read.service';
import { AdminBookingWriteService } from '../services/admin-booking-write.service';
import {
  AdminAssignBookingDto,
  AdminCancelBookingDto,
  AdminRefundBookingDto,
} from '../dto/admin-booking-actions.dto';

/**
 * Admin bookings — read projection for the ops console (queue + detail). Any admin audience
 * (Ops/Finance/Super Admin) can read; no role restriction because it's read-only and every ops
 * function needs to see bookings. Write actions (override/cancel/refund) are a separate slice.
 */
@ApiTags('admin: bookings')
@ApiBearerAuth()
@Controller('admin/bookings')
@UseGuards(JwtAuthGuard, RolesGuard)
@Audience(AuthAudience.ADMIN)
export class AdminBookingController {
  constructor(
    private readonly read: AdminBookingReadService,
    private readonly write: AdminBookingWriteService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List bookings for ops (paged, filterable).' })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'city', required: false })
  @ApiQuery({ name: 'driverId', required: false })
  @ApiQuery({ name: 'customerId', required: false })
  @ApiQuery({ name: 'from', required: false, description: 'ISO date (created_at >=)' })
  @ApiQuery({ name: 'to', required: false, description: 'ISO date (created_at <=)' })
  @ApiQuery({ name: 'q', required: false, description: 'Search by booking code' })
  @ApiQuery({ name: 'limit', required: false })
  @ApiQuery({ name: 'offset', required: false })
  list(
    @Query('status') status?: string,
    @Query('city') city?: string,
    @Query('driverId') driverId?: string,
    @Query('customerId') customerId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('q') q?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    const parsedLimit = Math.min(Math.max(parseInt(limit ?? '50', 10) || 50, 1), 200);
    const parsedOffset = Math.max(parseInt(offset ?? '0', 10) || 0, 0);
    return this.read.list({
      status,
      city,
      driverId,
      customerId,
      from,
      to,
      q,
      limit: parsedLimit,
      offset: parsedOffset,
    });
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get one booking with fare breakdown, state timeline, and payment status.',
  })
  @ApiResponse({
    status: 200,
    description: 'Full booking detail (fields, fareBreakdown, timeline[], paymentStatus).',
  })
  detail(@Param('id') id: string) {
    return this.read.detail(id);
  }

  @Post(':bookingId/assign')
  @Idempotent()
  @Roles(AdminRole.SUPER_ADMIN, AdminRole.OPS)
  @ApiOperation({ summary: 'Force-assign a driver (manual dispatch override).' })
  @ApiResponse({
    status: 201,
    description: 'Updated booking detail (same shape as GET /admin/bookings/:id).',
  })
  assign(
    @CurrentPrincipal() p: AuthPrincipal,
    @Param('bookingId') bookingId: string,
    @Body() dto: AdminAssignBookingDto,
  ) {
    return this.write.assign(p.subjectId, bookingId, dto);
  }

  @Post(':bookingId/cancel')
  @Idempotent()
  @Roles(AdminRole.SUPER_ADMIN, AdminRole.OPS)
  @ApiOperation({ summary: 'Admin cancel with reason (fee override/waive + refund policy).' })
  @ApiResponse({
    status: 201,
    description: 'Updated booking detail (same shape as GET /admin/bookings/:id).',
  })
  cancel(
    @CurrentPrincipal() p: AuthPrincipal,
    @Param('bookingId') bookingId: string,
    @Body() dto: AdminCancelBookingDto,
  ) {
    return this.write.cancel(p.subjectId, bookingId, dto);
  }

  @Post(':bookingId/refund')
  @Idempotent()
  @Roles(AdminRole.SUPER_ADMIN, AdminRole.FINANCE)
  @ApiOperation({
    summary: 'Standalone refund (goodwill/overcharge), independent of cancellation.',
  })
  @ApiResponse({
    status: 201,
    description: 'Updated booking detail (same shape as GET /admin/bookings/:id).',
  })
  refund(
    @CurrentPrincipal() p: AuthPrincipal,
    @Param('bookingId') bookingId: string,
    @Body() dto: AdminRefundBookingDto,
  ) {
    return this.write.refund(p.subjectId, bookingId, dto);
  }
}
