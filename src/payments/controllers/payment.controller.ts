import { Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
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
import { PaymentService } from '../services/payment.service';

/** Customer-facing payment: create the gateway order for a booking, read its status. */
@ApiTags('payments')
@ApiBearerAuth()
@Controller('bookings/:id/payment')
@UseGuards(JwtAuthGuard, RolesGuard)
@Audience(AuthAudience.APP)
@Roles(AppRole.CUSTOMER)
export class PaymentController {
  constructor(private readonly payments: PaymentService) {}

  @Post('order')
  @ApiOperation({ summary: 'Create (or fetch) the payment order for a booking.' })
  createOrder(@CurrentPrincipal() p: AuthPrincipal, @Param('id') id: string) {
    return this.payments.createOrderForBooking(p.subjectId, id);
  }

  @Get()
  @ApiOperation({ summary: 'Payment status for a booking.' })
  status(@Param('id') id: string) {
    return this.payments.getForBooking(id);
  }
}
