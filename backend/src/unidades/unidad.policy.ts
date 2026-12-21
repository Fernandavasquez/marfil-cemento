import { Policy } from '@nestjs/authorization';
import { RolUsuario, type Usuario } from '../usuarios/entities/usuario.entity.js';

@Policy()
export class UnidadPolicy {
  /** Crear, editar y activar/desactivar unidades: admin y secretaria (igual que la materia prima). */
  gestionar(usuario: Usuario | null) {
    return usuario?.rol === RolUsuario.ADMIN || usuario?.rol === RolUsuario.SECRETARIA;
  }

  /** Eliminar una unidad que ninguna materia prima usa: solo admin. */
  eliminar(usuario: Usuario | null) {
    return usuario?.rol === RolUsuario.ADMIN;
  }
}
