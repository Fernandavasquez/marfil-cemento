import { Policy } from '@nestjs/authorization';
import { RolUsuario, type Usuario } from '../usuarios/entities/usuario.entity.js';

@Policy()
export class ControlMensualPolicy {
  /** Ver el control mensual de inventario: todos. */
  ver(usuario: Usuario | null) {
    return !!usuario;
  }

  /** Fijar el restante inicial de facturación: solo el administrador. */
  configurar(usuario: Usuario | null) {
    return usuario?.rol === RolUsuario.ADMIN;
  }
}
