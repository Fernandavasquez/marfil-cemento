import { Policy } from '@nestjs/authorization';
import { RolUsuario, type Usuario } from '../usuarios/entities/usuario.entity.js';

@Policy()
export class CategoriaPolicy {
  /** Crear, editar y activar/desactivar categorías: admin y secretaria. */
  gestionar(usuario: Usuario | null) {
    return usuario?.rol === RolUsuario.ADMIN || usuario?.rol === RolUsuario.SECRETARIA;
  }

  /** Eliminar una categoría sin materia prima: solo admin. */
  eliminar(usuario: Usuario | null) {
    return usuario?.rol === RolUsuario.ADMIN;
  }
}
