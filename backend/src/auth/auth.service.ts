import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { PasswordHasher, TokenService } from '@nestjs/authentication';
import type { Usuario } from '../usuarios/entities/usuario.entity.js';
import { UsuariosService } from '../usuarios/usuarios.service.js';
import type { CambiarPasswordDto } from './dto/cambiar-password.dto.js';
import type { LoginDto } from './dto/login.dto.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly usuarios: UsuariosService,
    private readonly passwordHasher: PasswordHasher,
    private readonly tokens: TokenService,
  ) {}

  async login({ email, password }: LoginDto) {
    const encontrado = await this.usuarios.findCredenciales(email);
    // verify() compara contra un hash ficticio si el correo no existe: así el
    // tiempo de respuesta no revela qué correos están registrados.
    const valido = await this.passwordHasher.verify(password, encontrado?.passwordHash);
    if (!valido || !encontrado || !encontrado.activo) {
      throw new UnauthorizedException('Correo o contraseña incorrectos');
    }

    if (this.passwordHasher.needsRehash(encontrado.passwordHash!)) {
      await this.usuarios.actualizarHash(encontrado.id, await this.passwordHasher.hash(password));
    }

    const { accessToken, expiresIn } = await this.tokens.issue(encontrado.id, {
      method: 'password',
    });
    const { passwordHash: _omitido, ...usuario } = encontrado;
    return { accessToken, expiresIn, usuario };
  }

  /** El usuario con sesión cambia su propia contraseña, confirmando la actual. */
  async cambiarPassword(usuario: Usuario, { passwordActual, passwordNueva }: CambiarPasswordDto) {
    const credenciales = await this.usuarios.findCredenciales(usuario.email);
    const valida = await this.passwordHasher.verify(passwordActual, credenciales?.passwordHash);
    if (!valida) {
      throw new BadRequestException('La contraseña actual no es correcta');
    }
    if (passwordActual === passwordNueva) {
      throw new BadRequestException('La nueva contraseña debe ser distinta de la actual');
    }
    await this.usuarios.actualizarHash(usuario.id, await this.passwordHasher.hash(passwordNueva));
  }
}
