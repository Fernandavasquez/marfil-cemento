import { Policy } from '@nestjs/authorization';
import { RolUsuario, type Usuario } from '../usuarios/entities/usuario.entity.js';

@Policy()
export class BancoPolicy {
  /** Ver los bancos y sus cantidades: admin, secretaria y caja. */
  ver(usuario: Usuario | null) {
    return (
      usuario?.rol === RolUsuario.ADMIN ||
      usuario?.rol === RolUsuario.SECRETARIA ||
      usuario?.rol === RolUsuario.CAJA
    );
  }

  /** Crear, editar y activar/desactivar: admin y secretaria. */
  gestionar(usuario: Usuario | null) {
    return usuario?.rol === RolUsuario.ADMIN || usuario?.rol === RolUsuario.SECRETARIA;
  }

  /** Eliminar: solo admin. */
  eliminar(usuario: Usuario | null) {
    return usuario?.rol === RolUsuario.ADMIN;
  }
}
