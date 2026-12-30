import { Policy } from '@nestjs/authorization';
import { RolUsuario, type Usuario } from '../usuarios/entities/usuario.entity.js';

@Policy()
export class BancoPolicy {
  /** Ver los bancos, su saldo y su historial: admin, secretaria y caja. */
  ver(usuario: Usuario | null) {
    return (
      usuario?.rol === RolUsuario.ADMIN ||
      usuario?.rol === RolUsuario.SECRETARIA ||
      usuario?.rol === RolUsuario.CAJA
    );
  }

  /** Crear, editar, activar/desactivar y anotar saldo, depósitos o retiros: admin y secretaria. */
  gestionar(usuario: Usuario | null) {
    return usuario?.rol === RolUsuario.ADMIN || usuario?.rol === RolUsuario.SECRETARIA;
  }

  /** Anular un movimiento anotado a mano: solo admin. */
  anularMovimiento(usuario: Usuario | null) {
    return usuario?.rol === RolUsuario.ADMIN;
  }

  /** Eliminar: solo admin. */
  eliminar(usuario: Usuario | null) {
    return usuario?.rol === RolUsuario.ADMIN;
  }
}
