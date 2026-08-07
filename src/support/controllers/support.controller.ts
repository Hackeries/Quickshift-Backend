import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthAudience } from '../../common/auth/auth.constants';
import { Audience, CurrentPrincipal, AuthPrincipal } from '../../common/auth/auth.decorators';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard';
import { RolesGuard } from '../../common/auth/roles.guard';
import { AddMessageDto, CreateTicketDto } from '../dto/support.dto';
import { SupportService } from '../services/support.service';
import { PartyType } from '../support.enums';

/** Support tickets for app users (customer/driver). Role is inferred from the principal. */
@ApiTags('support')
@ApiBearerAuth()
@Controller('support/tickets')
@UseGuards(JwtAuthGuard, RolesGuard)
@Audience(AuthAudience.APP)
export class SupportController {
  constructor(private readonly support: SupportService) {}

  private party(p: AuthPrincipal): PartyType {
    return p.role === 'driver' ? PartyType.DRIVER : PartyType.CUSTOMER;
  }

  @Post()
  @ApiOperation({ summary: 'Open a support ticket.' })
  create(@CurrentPrincipal() p: AuthPrincipal, @Body() dto: CreateTicketDto) {
    return this.support.create(this.party(p), p.subjectId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List my tickets.' })
  mine(@CurrentPrincipal() p: AuthPrincipal) {
    return this.support.listMine(p.subjectId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get one of my tickets with its thread.' })
  get(@CurrentPrincipal() p: AuthPrincipal, @Param('id') id: string) {
    return this.support.getForRequester(p.subjectId, id);
  }

  @Post(':id/messages')
  @ApiOperation({ summary: 'Reply on my ticket.' })
  reply(@CurrentPrincipal() p: AuthPrincipal, @Param('id') id: string, @Body() dto: AddMessageDto) {
    return this.support.addMessage(id, this.party(p), p.subjectId, dto, p.subjectId);
  }
}
