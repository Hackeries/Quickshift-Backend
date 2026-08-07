import { Body, Controller, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/auth/auth.decorators';
import { QuoteRequestDto } from '../dto/quote.dto';
import { QuoteService } from '../services/quote.service';

/**
 * Public fare preview used by the booking flow (M5). Returns the customer-facing breakdown
 * (commission stripped). Blocked with RATES_NOT_CONFIGURED until a Super Admin publishes
 * pricing — fail closed, never a guessed price.
 */
@ApiTags('quotes')
@Controller('quotes')
export class QuotePublicController {
  constructor(private readonly quotes: QuoteService) {}

  @Public()
  @Post('preview')
  @ApiOperation({ summary: 'Preview a fare (customer-facing breakdown, no commission).' })
  preview(@Body() dto: QuoteRequestDto) {
    return this.quotes.preview(dto);
  }
}
