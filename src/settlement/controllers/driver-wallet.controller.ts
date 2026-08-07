import { Controller, Get, UseGuards } from '@nestjs/common';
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
import { DriverService } from '../../dispatch/services/driver.service';
import { WalletService } from '../services/wallet.service';
import { walletView, ledgerView } from '../settlement.view';

/** A driver's view of their own wallet + ledger. */
@ApiTags('driver: wallet')
@ApiBearerAuth()
@Controller('drivers/me/wallet')
@UseGuards(JwtAuthGuard, RolesGuard)
@Audience(AuthAudience.APP)
@Roles(AppRole.DRIVER)
export class DriverWalletController {
  constructor(
    private readonly drivers: DriverService,
    private readonly wallet: WalletService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'My wallet balance.' })
  async me(@CurrentPrincipal() p: AuthPrincipal) {
    const driver = await this.drivers.getByUserId(p.subjectId);
    const w = await this.wallet.ensureWallet(driver.id);
    return walletView(w);
  }

  @Get('ledger')
  @ApiOperation({ summary: 'My wallet ledger (most recent first).' })
  async ledger(@CurrentPrincipal() p: AuthPrincipal) {
    const driver = await this.drivers.getByUserId(p.subjectId);
    const entries = await this.wallet.listLedger(driver.id);
    return entries.map(ledgerView);
  }
}
