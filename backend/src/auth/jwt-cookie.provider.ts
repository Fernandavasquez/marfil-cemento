import { Injectable, type ExecutionContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AuthenticationError,
  AuthenticationProvider,
  AuthenticationRegistry,
  JwtVerifier,
} from '@nestjs/authentication';
import type { Usuario } from '../usuarios/entities/usuario.entity.js';
import { UsuariosService } from '../usuarios/usuarios.service.js';
import { AUTH_COOKIE } from './auth.types.js';

/**
 * Acepta el token de acceso en `Authorization: Bearer <token>` (Postman, otros
 * clientes) o en la cookie HttpOnly `marfil_token` (el frontend).
 * Carga el usuario en cada petición: un usuario desactivado pierde el acceso al instante.
 */
@Injectable()
export class JwtCookieProvider extends AuthenticationProvider<Usuario> {
  private readonly verifier: JwtVerifier;

  constructor(
    config: ConfigService,
    private readonly usuarios: UsuariosService,
    registry: AuthenticationRegistry,
  ) {
    super();
    this.verifier = new JwtVerifier({ key: config.getOrThrow<string>('JWT_SECRET') });
    registry.registerProvider(this);
  }

  async authenticate(context: ExecutionContext) {
    const token = this.extraerToken(context);
    if (!token) return null; // sin credenciales: el guard responde 401

    let sub: string | undefined;
    try {
      ({ sub } = await this.verifier.verify(token));
    } catch {
      throw new AuthenticationError('Sesión inválida o expirada');
    }
    const usuario = sub ? await this.usuarios.findById(sub) : null;
    if (!usuario?.activo) throw new AuthenticationError('Sesión inválida o expirada');
    return { user: usuario };
  }

  challenge() {
    return 'Bearer';
  }

  private extraerToken(context: ExecutionContext): string | undefined {
    const auth = this.header(context, 'authorization');
    if (auth?.startsWith('Bearer ')) return auth.slice(7);

    const cookies = this.header(context, 'cookie');
    if (!cookies) return undefined;
    for (const parte of cookies.split(';')) {
      const [nombre, ...valor] = parte.trim().split('=');
      if (nombre === AUTH_COOKIE) return decodeURIComponent(valor.join('='));
    }
    return undefined;
  }
}
