import { Body, Controller, Post, UseGuards } from '@nestjs/common';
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
import { CreateRatingDto } from '../dto/create-rating.dto';
import { RatingService } from '../services/rating.service';
import { Param } from '@nestjs/common';

/** Post-trip ratings. Customer rates driver; driver rates customer. */
@ApiTags('ratings')
@ApiBearerAuth()
@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
@Audience(AuthAudience.APP)
export class RatingController {
  constructor(private readonly ratings: RatingService) {}

  @Post('bookings/:id/rate-driver')
  @Roles(AppRole.CUSTOMER)
  @ApiOperation({ summary: 'Customer rates the driver of a completed booking.' })
  rateDriver(
    @CurrentPrincipal() p: AuthPrincipal,
    @Param('id') id: string,
    @Body() dto: CreateRatingDto,
  ) {
    return this.ratings.customerRateDriver(p.subjectId, id, dto.stars, dto.comment);
  }

  @Post('drivers/me/bookings/:id/rate-customer')
  @Roles(AppRole.DRIVER)
  @ApiOperation({ summary: 'Driver rates the customer of a completed booking.' })
  rateCustomer(
    @CurrentPrincipal() p: AuthPrincipal,
    @Param('id') id: string,
    @Body() dto: CreateRatingDto,
  ) {
    return this.ratings.driverRateCustomer(p.subjectId, id, dto.stars, dto.comment);
  }
}
