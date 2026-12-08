import { Policy } from '@nestjs/authorization';
import { RolUsuario, type Usuario } from '../usuarios/entities/usuario.entity.js';

@Policy()
export class ProductoPolicy {
  /** Crear, editar y activar/desactivar materia prima: admin y secretaria. */
  gestionar(usuario: Usuario | null) {
    return usuario?.rol === RolUsuario.ADMIN || usuario?.rol === RolUsuario.SECRETARIA;
  }

  /** Borrar definitivamente: solo admin (lo normal es desactivar). */
  eliminar(usuario: Usuario | null) {
    return usuario?.rol === RolUsuario.ADMIN;
  }
}
