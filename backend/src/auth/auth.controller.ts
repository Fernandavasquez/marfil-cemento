import {
  Body,
  Controller,
  Get,
  Patch,
  HttpCode,
  HttpStatus,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CurrentUser, Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { CookieOptions, Response } from 'express';
import type { Usuario } from '../usuarios/entities/usuario.entity.js';
import { AuthService } from './auth.service.js';
import { AUTH_COOKIE } from './auth.types.js';
import { CambiarPasswordDto } from './dto/cambiar-password.dto.js';
import { LoginDto } from './dto/login.dto.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly config: ConfigService,
  ) {}

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } }) // 5 intentos por minuto por IP
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response) {
    const resultado = await this.authService.login(dto);
    res.cookie(AUTH_COOKIE, resultado.accessToken, {
      ...this.opcionesCookie(),
      maxAge: resultado.expiresIn * 1000,
    });
    return resultado;
  }

  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie(AUTH_COOKIE, this.opcionesCookie());
  }

  @Get('perfil')
  @Can.Anyone()
  perfil(@CurrentUser() usuario: Usuario) {
    return usuario;
  }

  @Patch('password')
  @Can.Anyone()
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } }) // evita adivinar la contraseña actual
  cambiarPassword(@CurrentUser() usuario: Usuario, @Body() dto: CambiarPasswordDto) {
    return this.authService.cambiarPassword(usuario, dto);
  }

  private opcionesCookie(): CookieOptions {
    return {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.config.get<string>('COOKIE_SECURE', 'false') === 'true',
      path: '/',
    };
  }
}
