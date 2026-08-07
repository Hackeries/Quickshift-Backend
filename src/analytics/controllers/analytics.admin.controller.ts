import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthAudience } from '../../common/auth/auth.constants';
import { Audience } from '../../common/auth/auth.decorators';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard';
import { RolesGuard } from '../../common/auth/roles.guard';
import { AnalyticsService } from '../services/analytics.service';

/** Admin operational analytics (read-only aggregates). */
@ApiTags('admin: analytics')
@ApiBearerAuth()
@Controller('admin/analytics')
@UseGuards(JwtAuthGuard, RolesGuard)
@Audience(AuthAudience.ADMIN)
export class AnalyticsAdminController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get('overview')
  @ApiOperation({ summary: 'Headline operational overview (bookings, revenue, drivers, claims).' })
  overview() {
    return this.analytics.overview();
  }

  @Get('bookings-trend')
  @ApiOperation({ summary: 'Daily booking counts over the last N days.' })
  trend(@Query('days') days?: string) {
    return this.analytics.bookingsTrend(days ? Number(days) : 30);
  }

  @Get('top-drivers')
  @ApiOperation({ summary: 'Top drivers by net earnings.' })
  topDrivers(@Query('limit') limit?: string) {
    return this.analytics.topDrivers(limit ? Number(limit) : 10);
  }
}
