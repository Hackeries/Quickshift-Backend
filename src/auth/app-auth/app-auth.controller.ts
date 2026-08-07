import { Body, Controller, Post, Req } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { Public } from '../../common/auth/auth.decorators';
import { AppLoginDto } from '../dto/app-login.dto';
import { RefreshDto } from '../dto/refresh.dto';
import { AppAuthService } from './app-auth.service';

function meta(req: Request) {
  return { ip: req.ip ?? null, userAgent: req.headers['user-agent'] ?? null };
}

@ApiTags('auth: app')
@Controller('auth/app')
export class AppAuthController {
  constructor(private readonly service: AppAuthService) {}

  @Public()
  @Post('login')
  @ApiOperation({ summary: 'Log in an app user (Customer/Driver) with an OTP identity token.' })
  async login(@Body() dto: AppLoginDto, @Req() req: Request) {
    const result = await this.service.login(dto.identityToken, dto.role, meta(req));
    return {
      accessToken: result.session.accessToken,
      refreshToken: result.session.refreshToken,
      accessExpiresIn: result.session.accessExpiresIn,
      refreshExpiresAt: result.session.refreshExpiresAt,
      user: result.user,
    };
  }

  @Public()
  @Post('refresh')
  @ApiOperation({ summary: 'Rotate an app-user session using a refresh token.' })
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
  @ApiOperation({ summary: 'Revoke an app-user session (its whole token family).' })
  async logout(@Body() dto: RefreshDto) {
    await this.service.logout(dto.refreshToken);
    return { success: true };
  }
}
