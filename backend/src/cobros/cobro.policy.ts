import { Policy } from '@nestjs/authorization';
import { RolUsuario, type Usuario } from '../usuarios/entities/usuario.entity.js';

const tieneRol = (usuario: Usuario | null, ...roles: RolUsuario[]) =>
  !!usuario && roles.includes(usuario.rol);

@Policy()
export class CobroPolicy {
  /** Ver cobros y cuentas por cobrar: admin, secretaria, vendedor y caja. */
  ver(usuario: Usuario | null) {
    return tieneRol(usuario, RolUsuario.ADMIN, RolUsuario.SECRETARIA, RolUsuario.VENDEDOR, RolUsuario.CAJA);
  }

  /** Registrar un cobro: admin, secretaria y caja. */
  registrar(usuario: Usuario | null) {
    return tieneRol(usuario, RolUsuario.ADMIN, RolUsuario.SECRETARIA, RolUsuario.CAJA);
  }

  /** Anular un cobro: solo el administrador. */
  anular(usuario: Usuario | null) {
    return tieneRol(usuario, RolUsuario.ADMIN);
  }
}
