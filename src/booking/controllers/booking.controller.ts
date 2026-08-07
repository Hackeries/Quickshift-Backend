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
import { Idempotent } from '../../common/idempotency/idempotent.decorator';
import { QuoteBookingDto } from '../dto/quote-booking.dto';
import { ConfirmBookingDto } from '../dto/confirm-booking.dto';
import { CancelBookingDto } from '../dto/cancel-booking.dto';
import { BookingQuoteService } from '../services/booking-quote.service';
import { BookingService } from '../services/booking.service';
import { BookingTransitionService } from '../services/booking-transition.service';
import { BookingOtpService } from '../services/booking-otp.service';
import { bookingView, quoteView } from '../booking.view';

/**
 * Customer booking flow (§4.3). App audience, customer role. Two-step: quote (validates
 * compatibility + weight, prices, persists a short-lived quote) then confirm (freezes the
 * fare onto a booking). Reads are scoped to the authenticated customer.
 */
@ApiTags('bookings')
@ApiBearerAuth()
@Controller('bookings')
@UseGuards(JwtAuthGuard, RolesGuard)
@Audience(AuthAudience.APP)
@Roles(AppRole.CUSTOMER)
export class BookingController {
  constructor(
    private readonly quoteService: BookingQuoteService,
    private readonly bookingService: BookingService,
    private readonly transitions: BookingTransitionService,
    private readonly otps: BookingOtpService,
  ) {}

  @Post('quote')
  @ApiOperation({ summary: 'Quote a booking: validate compatibility + weight, price the trip.' })
  async quote(@CurrentPrincipal() principal: AuthPrincipal, @Body() dto: QuoteBookingDto) {
    const quote = await this.quoteService.createQuote(principal.subjectId, dto);
    return quoteView(quote);
  }

  @Post()
  @Idempotent()
  @ApiOperation({ summary: 'Confirm a quote into a booking (idempotent; freezes the fare).' })
  async create(@CurrentPrincipal() principal: AuthPrincipal, @Body() dto: ConfirmBookingDto) {
    const booking = await this.bookingService.confirm(principal.subjectId, dto);
    return bookingView(booking);
  }

  @Get()
  @ApiOperation({ summary: "List the customer's own bookings." })
  async list(@CurrentPrincipal() principal: AuthPrincipal) {
    const rows = await this.bookingService.listForCustomer(principal.subjectId);
    return rows.map(bookingView);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get one of the customer’s bookings.' })
  async get(@CurrentPrincipal() principal: AuthPrincipal, @Param('id') id: string) {
    const booking = await this.bookingService.getForCustomer(principal.subjectId, id);
    return bookingView(booking);
  }

  @Get(':id/history')
  @ApiOperation({ summary: 'Status history for one of the customer’s bookings.' })
  async history(@CurrentPrincipal() principal: AuthPrincipal, @Param('id') id: string) {
    await this.bookingService.getForCustomer(principal.subjectId, id); // ownership check
    return this.transitions.history(id);
  }

  @Get(':id/otp')
  @ApiOperation({ summary: 'Get the pickup/drop verification codes for the customer’s booking.' })
  async otp(@CurrentPrincipal() principal: AuthPrincipal, @Param('id') id: string) {
    await this.bookingService.getForCustomer(principal.subjectId, id); // ownership check
    return this.otps.codesForBooking(id);
  }

  @Get(':id/cancellation-quote')
  @ApiOperation({ summary: 'Preview the cancellation fee before cancelling.' })
  cancellationQuote(@CurrentPrincipal() principal: AuthPrincipal, @Param('id') id: string) {
    return this.bookingService.cancellationQuote(principal.subjectId, id);
  }

  @Post(':id/cancel')
  @ApiOperation({ summary: 'Cancel one of the customer’s bookings (pre-transit).' })
  async cancel(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id') id: string,
    @Body() dto: CancelBookingDto,
  ) {
    const booking = await this.bookingService.cancelByCustomer(principal.subjectId, id, dto.reason);
    return bookingView(booking);
  }
}
