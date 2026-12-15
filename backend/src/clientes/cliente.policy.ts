import { Policy } from '@nestjs/authorization';
import { RolUsuario, type Usuario } from '../usuarios/entities/usuario.entity.js';

const GESTIONAN = [RolUsuario.ADMIN, RolUsuario.SECRETARIA, RolUsuario.VENDEDOR, RolUsuario.CAJA];

@Policy()
export class ClientePolicy {
  /** Ver la lista: todos (el bodeguero elige el cliente al registrar una salida). */
  ver(usuario: Usuario | null) {
    return !!usuario;
  }

  /** Crear, editar y activar/desactivar: admin, secretaria, vendedor y caja. */
  gestionar(usuario: Usuario | null) {
    return !!usuario && GESTIONAN.includes(usuario.rol);
  }

  /** Eliminar: solo admin. */
  eliminar(usuario: Usuario | null) {
    return usuario?.rol === RolUsuario.ADMIN;
  }
}
