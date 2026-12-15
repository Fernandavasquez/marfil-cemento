import { Policy } from '@nestjs/authorization';
import { RolUsuario, type Usuario } from '../usuarios/entities/usuario.entity.js';

@Policy()
export class InventarioPolicy {
  /** Ver los movimientos de inventario: todos. */
  ver(usuario: Usuario | null) {
    return !!usuario;
  }

  /** Corregir la existencia con un conteo físico: solo el administrador. */
  ajustar(usuario: Usuario | null) {
    return usuario?.rol === RolUsuario.ADMIN;
  }
}
