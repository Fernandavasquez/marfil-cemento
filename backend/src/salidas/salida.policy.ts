import { Policy } from '@nestjs/authorization';
import { RolUsuario, type Usuario } from '../usuarios/entities/usuario.entity.js';

@Policy()
export class SalidaPolicy {
  /** Ver las salidas: todos (vendedor y caja las necesitan para facturar). */
  ver(usuario: Usuario | null) {
    return !!usuario;
  }

  /** Registrar salidas de bodega: bodeguero y administrador. */
  registrar(usuario: Usuario | null) {
    return usuario?.rol === RolUsuario.BODEGUERO || usuario?.rol === RolUsuario.ADMIN;
  }

  /** Cambiar si el cliente quiere factura: quienes facturan (administrador, vendedor y caja). */
  cambiarFactura(usuario: Usuario | null) {
    return usuario?.rol === RolUsuario.ADMIN || usuario?.rol === RolUsuario.VENDEDOR || usuario?.rol === RolUsuario.CAJA;
  }

  /** Anular una salida registrada por error (devuelve la existencia): solo el administrador. */
  anular(usuario: Usuario | null) {
    return usuario?.rol === RolUsuario.ADMIN;
  }
}
