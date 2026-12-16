import { Policy } from '@nestjs/authorization';
import { RolUsuario, type Usuario } from '../usuarios/entities/usuario.entity.js';

@Policy()
export class BitacoraPolicy {
  /** La bitácora solo la ve el administrador. */
  ver(usuario: Usuario | null) {
    return usuario?.rol === RolUsuario.ADMIN;
  }
}
