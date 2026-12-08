import type { Usuario } from '../usuarios/entities/usuario.entity.js';

declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: Usuario;
    refreshTokens: false;
  }
}

/** Cookie HttpOnly donde el navegador guarda el token de acceso. */
export const AUTH_COOKIE = 'marfil_token';
