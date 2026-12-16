import { Policy } from '@nestjs/authorization';
import { RolUsuario, type Usuario } from '../usuarios/entities/usuario.entity.js';

@Policy()
export class CierrePolicy {
  /** Ver, cerrar y reabrir meses: solo el administrador. */
  gestionar(usuario: Usuario | null) {
    return usuario?.rol === RolUsuario.ADMIN;
  }
}
