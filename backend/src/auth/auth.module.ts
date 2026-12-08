import { Module } from '@nestjs/common';
import { UsuariosModule } from '../usuarios/usuarios.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { JwtCookieProvider } from './jwt-cookie.provider.js';

@Module({
  imports: [UsuariosModule],
  controllers: [AuthController],
  providers: [AuthService, JwtCookieProvider],
})
export class AuthModule {}
