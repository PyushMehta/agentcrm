import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { EnvironmentVariables } from '../config/env.validation';
import { Public } from './decorators/public.decorator';
import { CurrentUser } from './decorators/current-user.decorator';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { AuthResponseDto } from './dto/auth-response.dto';
import { MeResponseDto } from './dto/me-response.dto';
import { AuthService, AuthSessionResult } from './services/auth.service';
import {
  buildClearCookieOptions,
  buildRefreshCookieOptions,
  REFRESH_TOKEN_COOKIE_NAME,
} from './auth.constants';
import type { AuthenticatedUser } from './interfaces/jwt-payload.interface';
import type { RequestMeta } from './services/refresh-token.service';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService<EnvironmentVariables, true>,
  ) {}

  @Public()
  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  async register(
    @Body() dto: RegisterDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthResponseDto> {
    const result = await this.authService.register(
      dto,
      this.requestMeta(request),
    );
    this.setRefreshCookie(response, result);
    return result.authResponse;
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() dto: LoginDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthResponseDto> {
    const result = await this.authService.login(dto, this.requestMeta(request));
    this.setRefreshCookie(response, result);
    return result.authResponse;
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthResponseDto> {
    const rawRefreshToken = this.readRefreshCookie(request);
    const result = await this.authService.refresh(
      rawRefreshToken,
      this.requestMeta(request),
    );
    this.setRefreshCookie(response, result);
    return result.authResponse;
  }

  // Public: logging out must work even with an expired/invalid access
  // token — a user with a stale session still needs to be able to clear
  // it. Revocation is driven entirely by the refresh cookie.
  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const rawRefreshToken = request.cookies?.[REFRESH_TOKEN_COOKIE_NAME] as
      string | undefined;
    await this.authService.logout(rawRefreshToken);

    const nodeEnv = this.configService.get('NODE_ENV', { infer: true });
    response.clearCookie(
      REFRESH_TOKEN_COOKIE_NAME,
      buildClearCookieOptions(nodeEnv),
    );
  }

  @Get('me')
  me(@CurrentUser() user: AuthenticatedUser): MeResponseDto {
    return MeResponseDto.fromAuthenticatedUser(user);
  }

  private requestMeta(request: Request): RequestMeta {
    return {
      userAgent: request.headers['user-agent'],
      ipAddress: request.ip,
    };
  }

  private readRefreshCookie(request: Request): string {
    const token = request.cookies?.[REFRESH_TOKEN_COOKIE_NAME] as
      string | undefined;
    if (!token) {
      // Deliberately the same UnauthorizedException shape refresh-token
      // validation itself throws — a missing cookie and an invalid token
      // are not meaningfully different to the caller.
      throw new UnauthorizedException('No refresh session found.');
    }
    return token;
  }

  private setRefreshCookie(
    response: Response,
    result: AuthSessionResult,
  ): void {
    const nodeEnv = this.configService.get('NODE_ENV', { infer: true });
    response.cookie(
      REFRESH_TOKEN_COOKIE_NAME,
      result.rawRefreshToken,
      buildRefreshCookieOptions(nodeEnv, result.refreshTokenExpiresAt),
    );
  }
}
