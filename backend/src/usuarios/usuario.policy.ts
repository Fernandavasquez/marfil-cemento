import { Policy } from '@nestjs/authorization';
import { RolUsuario, type Usuario } from './entities/usuario.entity.js';

@Policy()
export class UsuarioPolicy {
  /** Crear, listar y editar usuarios: solo administradores. */
  administrar(usuario: Usuario | null) {
    return usuario?.rol === RolUsuario.ADMIN;
  }
}
