import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthAudience } from '../../common/auth/auth.constants';
import { Audience, CurrentPrincipal, AuthPrincipal } from '../../common/auth/auth.decorators';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard';
import { RolesGuard } from '../../common/auth/roles.guard';
import { AddMessageDto, UpdateTicketDto } from '../dto/support.dto';
import { SupportService } from '../services/support.service';
import { PartyType, TicketStatus } from '../support.enums';

/** Admin support desk. */
@ApiTags('admin: support')
@ApiBearerAuth()
@Controller('admin/support/tickets')
@UseGuards(JwtAuthGuard, RolesGuard)
@Audience(AuthAudience.ADMIN)
export class SupportAdminController {
  constructor(private readonly support: SupportService) {}

  @Get()
  @ApiOperation({ summary: 'List tickets (optionally by status).' })
  list(@Query('status') status?: TicketStatus) {
    return this.support.list(status);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a ticket with its thread.' })
  get(@Param('id') id: string) {
    return this.support.getForAdmin(id);
  }

  @Post(':id/messages')
  @ApiOperation({ summary: 'Reply to a ticket.' })
  reply(@CurrentPrincipal() p: AuthPrincipal, @Param('id') id: string, @Body() dto: AddMessageDto) {
    return this.support.addMessage(id, PartyType.ADMIN, p.subjectId, dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update status / priority / assignment.' })
  update(
    @CurrentPrincipal() p: AuthPrincipal,
    @Param('id') id: string,
    @Body() dto: UpdateTicketDto,
  ) {
    return this.support.update(id, p.subjectId, dto);
  }
}
