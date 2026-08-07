import { Body, Controller, Post, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { Public } from '../../common/auth/auth.decorators';
import { AdminLoginDto } from '../dto/admin-login.dto';
import { RefreshDto } from '../dto/refresh.dto';
import { AdminAuthService } from './admin-auth.service';

function meta(req: Request) {
  return { ip: req.ip ?? null, userAgent: req.headers['user-agent'] ?? null };
}

@ApiTags('auth: admin')
@Controller('auth/admin')
export class AdminAuthController {
  constructor(private readonly service: AdminAuthService) {}

  @Public()
  // Tighter than the global limit: 5 login attempts / 60s / IP (lockout is the deeper guard).
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('login')
  @ApiOperation({ summary: 'Log in an admin (email + password).' })
  async login(@Body() dto: AdminLoginDto, @Req() req: Request) {
    const result = await this.service.login(dto.email, dto.password, meta(req));
    return {
      accessToken: result.session.accessToken,
      refreshToken: result.session.refreshToken,
      accessExpiresIn: result.session.accessExpiresIn,
      refreshExpiresAt: result.session.refreshExpiresAt,
      admin: result.admin,
    };
  }

  @Public()
  @Post('refresh')
  @ApiOperation({ summary: 'Rotate an admin session using a refresh token.' })
  async refresh(@Body() dto: RefreshDto, @Req() req: Request) {
    const session = await this.service.refresh(dto.refreshToken, meta(req));
    return {
      accessToken: session.accessToken,
      refreshToken: session.refreshToken,
      accessExpiresIn: session.accessExpiresIn,
      refreshExpiresAt: session.refreshExpiresAt,
    };
  }

  @Public()
  @Post('logout')
  @ApiOperation({ summary: 'Revoke an admin session (its whole token family).' })
  async logout(@Body() dto: RefreshDto) {
    await this.service.logout(dto.refreshToken);
    return { success: true };
  }
}
