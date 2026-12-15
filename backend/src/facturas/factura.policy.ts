import { Policy } from '@nestjs/authorization';
import { RolUsuario, type Usuario } from '../usuarios/entities/usuario.entity.js';

const tieneRol = (usuario: Usuario | null, ...roles: RolUsuario[]) =>
  !!usuario && roles.includes(usuario.rol);

@Policy()
export class FacturaPolicy {
  /** Ver las facturas a clientes: admin, secretaria, vendedor y caja. */
  ver(usuario: Usuario | null) {
    return tieneRol(usuario, RolUsuario.ADMIN, RolUsuario.SECRETARIA, RolUsuario.VENDEDOR, RolUsuario.CAJA);
  }

  /** Registrar facturas: admin, vendedor y caja. */
  registrar(usuario: Usuario | null) {
    return tieneRol(usuario, RolUsuario.ADMIN, RolUsuario.VENDEDOR, RolUsuario.CAJA);
  }

  /** Anular una factura: solo el administrador. */
  anular(usuario: Usuario | null) {
    return tieneRol(usuario, RolUsuario.ADMIN);
  }
}
