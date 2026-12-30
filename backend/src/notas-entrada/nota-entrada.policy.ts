import { Policy } from '@nestjs/authorization';
import { RolUsuario, type Usuario } from '../usuarios/entities/usuario.entity.js';

const tieneRol = (usuario: Usuario | null, ...roles: RolUsuario[]) =>
  !!usuario && roles.includes(usuario.rol);

@Policy()
export class NotaEntradaPolicy {
  /** Ver los pedidos: todos menos el vendedor. */
  ver(usuario: Usuario | null) {
    return tieneRol(
      usuario,
      RolUsuario.ADMIN,
      RolUsuario.SECRETARIA,
      RolUsuario.BODEGUERO,
      RolUsuario.CAJA,
    );
  }

  /** Registrar y corregir notas de entrada: secretaria y administrador. */
  registrar(usuario: Usuario | null) {
    return tieneRol(usuario, RolUsuario.ADMIN, RolUsuario.SECRETARIA);
  }

  /** Marcar un pedido liberado como facturado y pagar el abasto: secretaria y administrador. */
  facturar(usuario: Usuario | null) {
    return tieneRol(usuario, RolUsuario.ADMIN, RolUsuario.SECRETARIA);
  }

  /** Deshacer una factura o un pago de abasto marcado por error: solo el administrador. */
  deshacerFactura(usuario: Usuario | null) {
    return tieneRol(usuario, RolUsuario.ADMIN);
  }

  /** Liberar un pedido (el piloto ya lo recogió) o borrar uno: solo el administrador. */
  liberar(usuario: Usuario | null) {
    return tieneRol(usuario, RolUsuario.ADMIN);
  }
}
