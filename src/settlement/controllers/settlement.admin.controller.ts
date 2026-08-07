import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthAudience, AdminRole } from '../../common/auth/auth.constants';
import {
  Audience,
  CurrentPrincipal,
  Roles,
  AuthPrincipal,
} from '../../common/auth/auth.decorators';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard';
import { RolesGuard } from '../../common/auth/roles.guard';
import { WalletService } from '../services/wallet.service';
import { SettlementService } from '../services/settlement.service';
import { PayoutService } from '../services/payout.service';
import { ReconciliationJob } from '../services/reconciliation.job';
import { RequestPayoutDto } from '../dto/payout.dto';
import { walletView, ledgerView, settlementView, payoutView } from '../settlement.view';

/**
 * Admin settlement + payout operations. Reads open to any admin; payouts and manual settle are
 * Finance/Super Admin only (money-moving actions), audited.
 */
@ApiTags('admin: settlement')
@ApiBearerAuth()
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Audience(AuthAudience.ADMIN)
export class SettlementAdminController {
  constructor(
    private readonly wallet: WalletService,
    private readonly settlement: SettlementService,
    private readonly payout: PayoutService,
    private readonly reconciliation: ReconciliationJob,
  ) {}

  @Get('settlements')
  @ApiOperation({ summary: 'List settlements (optionally by driver).' })
  async listSettlements(@Query('driverId') driverId?: string) {
    return (await this.settlement.list(driverId)).map(settlementView);
  }

  @Get('drivers/:driverId/wallet')
  @ApiOperation({ summary: "A driver's wallet balance." })
  async wallet_(@Param('driverId') driverId: string) {
    return walletView(await this.wallet.getByDriver(driverId));
  }

  @Get('drivers/:driverId/wallet/ledger')
  @ApiOperation({ summary: "A driver's wallet ledger." })
  async ledger(@Param('driverId') driverId: string) {
    return (await this.wallet.listLedger(driverId)).map(ledgerView);
  }

  @Post('bookings/:bookingId/settle')
  @Roles(AdminRole.SUPER_ADMIN, AdminRole.FINANCE)
  @ApiOperation({ summary: 'Manually settle a delivered booking (recovery/fallback).' })
  async settle(@Param('bookingId') bookingId: string, @CurrentPrincipal() p: AuthPrincipal) {
    return settlementView(await this.settlement.settleBooking(bookingId, p.subjectId));
  }

  @Get('drivers/:driverId/payouts')
  @ApiOperation({ summary: "A driver's payouts." })
  async payouts(@Param('driverId') driverId: string) {
    return (await this.payout.list(driverId)).map(payoutView);
  }

  @Get('reconciliation')
  @Roles(AdminRole.SUPER_ADMIN, AdminRole.FINANCE)
  @ApiOperation({ summary: 'Run wallet reconciliation (balance == ledger sum) on demand.' })
  reconcile() {
    return this.reconciliation.reconcile();
  }

  @Post('drivers/:driverId/payout')
  @Roles(AdminRole.SUPER_ADMIN, AdminRole.FINANCE)
  @ApiOperation({ summary: 'Request a payout for a driver (debits wallet; records intent).' })
  async requestPayout(
    @Param('driverId') driverId: string,
    @Body() dto: RequestPayoutDto,
    @CurrentPrincipal() p: AuthPrincipal,
  ) {
    return payoutView(await this.payout.requestPayout(driverId, dto.amount, p.subjectId));
  }
}
