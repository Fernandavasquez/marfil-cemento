import { nombreMes } from '../common/cierres.js';

/**
 * Traduce cada petición que cambia datos a una línea de bitácora entendible.
 * Solo se leen campos seguros de la respuesta y del cuerpo (nunca contraseñas).
 */
export interface Accion {
  modulo: string;
  accion: string;
}

/** "MÉTODO /ruta" (patrón de Nest sin /api) → módulo y acción. */
export const ACCIONES: Record<string, Accion> = {
  'PATCH /auth/password': { modulo: 'Mi cuenta', accion: 'Cambió su contraseña' },
  'POST /bancos': { modulo: 'Bancos', accion: 'Agregó un banco' },
  'PATCH /bancos/:id': { modulo: 'Bancos', accion: 'Editó un banco' },
  'DELETE /bancos/:id': { modulo: 'Bancos', accion: 'Eliminó un banco' },
  'POST /bancos/:id/movimientos': { modulo: 'Bancos', accion: 'Anotó un movimiento de banco' },
  'POST /bancos/:id/movimientos/:movimientoId/anular': { modulo: 'Bancos', accion: 'Anuló un movimiento de banco' },
  'POST /categorias': { modulo: 'Categorías', accion: 'Creó una categoría' },
  'PATCH /categorias/:id': { modulo: 'Categorías', accion: 'Editó una categoría' },
  'DELETE /categorias/:id': { modulo: 'Categorías', accion: 'Eliminó una categoría' },
  'POST /unidades': { modulo: 'Unidades', accion: 'Creó una unidad de medida' },
  'PATCH /unidades/:id': { modulo: 'Unidades', accion: 'Editó una unidad de medida' },
  'DELETE /unidades/:id': { modulo: 'Unidades', accion: 'Eliminó una unidad de medida' },
  'POST /clientes': { modulo: 'Clientes', accion: 'Agregó un cliente' },
  'PATCH /clientes/:id': { modulo: 'Clientes', accion: 'Editó un cliente' },
  'DELETE /clientes/:id': { modulo: 'Clientes', accion: 'Eliminó un cliente' },
  'POST /cobros': { modulo: 'Cobros', accion: 'Registró un cobro' },
  'POST /cobros/:id/anular': { modulo: 'Cobros', accion: 'Anuló un cobro' },
  'PUT /control-mensual/pendientes-iniciales': { modulo: 'Control mensual', accion: 'Fijó restantes iniciales' },
  'POST /cierres': { modulo: 'Cierre de mes', accion: 'Cerró el mes' },
  'DELETE /cierres/:mes': { modulo: 'Cierre de mes', accion: 'Reabrió el mes' },
  'POST /facturas': { modulo: 'Facturas a clientes', accion: 'Registró una factura' },
  'POST /facturas/:id/anular': { modulo: 'Facturas a clientes', accion: 'Anuló una factura' },
  'POST /inventario/ajustes': { modulo: 'Inventario', accion: 'Ajustó la existencia' },
  'POST /notas-entrada': { modulo: 'Pedidos', accion: 'Registró un pedido' },
  'PATCH /notas-entrada/:id': { modulo: 'Pedidos', accion: 'Editó un pedido' },
  'POST /notas-entrada/:id/liberar': { modulo: 'Pedidos', accion: 'Liberó un pedido' },
  'POST /notas-entrada/:id/facturar': { modulo: 'Pedidos', accion: 'Anotó la factura del pedido' },
  'DELETE /notas-entrada/:id/factura': { modulo: 'Pedidos', accion: 'Quitó la factura del pedido' },
  'POST /notas-entrada/:id/pago': { modulo: 'Pedidos', accion: 'Pagó un abasto' },
  'POST /notas-entrada/:id/pago/anular': { modulo: 'Pedidos', accion: 'Quitó el pago de un abasto' },
  'PATCH /notas-entrada/:id/dias-gracia': { modulo: 'Pedidos', accion: 'Cambió los días de gracia' },
  'DELETE /notas-entrada/:id': { modulo: 'Pedidos', accion: 'Eliminó un pedido' },
  'POST /productos': { modulo: 'Materia prima', accion: 'Creó materia prima' },
  'PATCH /productos/minimos': { modulo: 'Materia prima', accion: 'Cambió existencias mínimas' },
  'PATCH /productos/:id': { modulo: 'Materia prima', accion: 'Editó materia prima' },
  'DELETE /productos/:id': { modulo: 'Materia prima', accion: 'Eliminó materia prima' },
  'POST /salidas': { modulo: 'Salidas de bodega', accion: 'Registró una salida' },
  'PATCH /salidas/:id/factura': { modulo: 'Salidas de bodega', accion: 'Cambió si la salida lleva factura' },
  'POST /salidas/:id/anular': { modulo: 'Salidas de bodega', accion: 'Anuló una salida' },
  'POST /usuarios': { modulo: 'Usuarios', accion: 'Creó un usuario' },
  'PATCH /usuarios/:id': { modulo: 'Usuarios', accion: 'Editó un usuario' },
  'DELETE /usuarios/:id': { modulo: 'Usuarios', accion: 'Eliminó un usuario' },
};

type Datos = Record<string, unknown> | null | undefined;
const texto = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '');
const nombreDe = (v: unknown) => (v && typeof v === 'object' ? texto((v as Record<string, unknown>).nombre) : '');
const q = (v: unknown) =>
  typeof v === 'number' ? `Q${v.toLocaleString('es-GT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '';

/** El documento afectado, a partir de la respuesta (o del cuerpo si no hay respuesta). */
export function referenciaDe(clave: string, respuesta: Datos, cuerpo: Datos, params: Record<string, string>): string {
  const r = respuesta ?? {};
  const factura = (f: unknown) => {
    const x = (f ?? {}) as Record<string, unknown>;
    return texto(x.serie) ? `${texto(x.serie)}-${texto(x.numero)}` : texto(x.numero);
  };
  if (clave.startsWith('POST /cobros')) {
    const s = r.salida as Record<string, unknown> | null | undefined;
    if (s) return [q(r.monto), `salida ${texto(s.numero)}`, nombreDe(s.cliente)].filter(Boolean).join(' · ');
    const f = (r.factura ?? {}) as Record<string, unknown>;
    return [q(r.monto), `factura ${factura(f)}`, nombreDe(f.cliente)].filter(Boolean).join(' · ');
  }
  if (clave.includes('/bancos/:id/movimientos')) return [texto(r.nombre), texto(r.tipo), q(r.monto)].filter(Boolean).join(' · ');
  if (clave.includes('/facturas')) return [`Factura ${factura(r)}`, nombreDe(r.cliente), q(r.total)].filter(Boolean).join(' · ');
  if (clave.includes('/notas-entrada')) return texto(r.numeroPedido) ? `Pedido ${texto(r.numeroPedido)}` : '';
  if (clave.includes('/salidas')) {
    return [texto(r.numero) ? `Salida ${texto(r.numero)}` : '', nombreDe(r.cliente)].filter(Boolean).join(' · ');
  }
  if (clave === 'POST /inventario/ajustes') {
    const p = (r.producto ?? {}) as Record<string, unknown>;
    return [texto(p.nombre), texto(r.cantidad) && `${Number(r.cantidad) > 0 ? '+' : ''}${texto(r.cantidad)}`].filter(Boolean).join(' · ');
  }
  if (clave === 'PATCH /productos/minimos') {
    const n = Array.isArray(cuerpo?.minimos) ? cuerpo.minimos.length : 0;
    return `${n} materia${n === 1 ? '' : 's'} prima${n === 1 ? '' : 's'}`;
  }
  if (clave === 'PUT /control-mensual/pendientes-iniciales') return texto(cuerpo?.mes) ? nombreMes(texto(cuerpo?.mes)) : '';
  if (clave.includes('/cierres')) {
    const mes = texto(r.mes) || params.mes || texto(cuerpo?.mes);
    return mes ? nombreMes(mes) : '';
  }
  if (clave.includes('/productos')) return [texto(r.codigo), texto(r.nombre)].filter(Boolean).join(' · ');
  if (clave.includes('/usuarios')) return [texto(r.nombre), texto(r.rol)].filter(Boolean).join(' · ');
  if (clave.includes('/clientes')) return [texto(r.nombre), texto(r.nit) && `NIT ${texto(r.nit)}`].filter(Boolean).join(' · ');
  return texto(r.nombre);
}

/** Detalle útil del cuerpo: motivo, y en ediciones, qué campos se cambiaron (sin valores sensibles). */
export function detalleDe(clave: string, cuerpo: Datos): string {
  if (!cuerpo) return '';
  const partes: string[] = [];
  if (texto(cuerpo.motivo)) partes.push(`Motivo: ${texto(cuerpo.motivo)}`);
  if (clave === 'POST /notas-entrada/:id/liberar') {
    partes.push(`Recogió: ${texto(cuerpo.piloto)}`, `Placa: ${texto(cuerpo.placa)}`, `Destino: ${texto(cuerpo.destino)}`);
  }
  if (clave === 'POST /notas-entrada/:id/pago') {
    partes.push(`Pagado el ${texto(cuerpo.fecha)}`);
    if (Number(cuerpo.interes) > 0) partes.push(`Interés: ${q(Number(cuerpo.interes))}`);
  }
  if (clave.endsWith('/dias-gracia')) partes.push(`Días: ${texto(cuerpo.diasGracia)}`);
  if (clave.endsWith('/salidas/:id/factura') || clave === 'POST /salidas') {
    if (cuerpo.conFactura === false) partes.push('Sin factura');
    else if (clave !== 'POST /salidas') partes.push('Con factura');
  }
  if (clave.startsWith('PATCH /') && clave.endsWith('/:id')) {
    const campos = Object.keys(cuerpo).filter((k) => !/password|contrasena/i.test(k));
    if ('activo' in cuerpo) partes.push(cuerpo.activo ? 'Lo activó' : 'Lo desactivó');
    const otros = campos.filter((k) => k !== 'activo');
    if (otros.length) partes.push(`Cambió: ${otros.join(', ')}`);
  }
  return partes.join(' · ').slice(0, 300);
}

/**
 * Para los borrados (la respuesta viene vacía y el registro desaparece), la
 * consulta que describe el documento antes de borrarlo. Devuelve una columna "ref".
 */
export const ANTES_DE_BORRAR: Record<string, string> = {
  'DELETE /notas-entrada/:id': `SELECT 'Pedido ' || numero_pedido || ' · Q' || to_char(total, 'FM999,999,990.00') AS ref FROM notas_entrada WHERE id = $1`,
  'DELETE /productos/:id': `SELECT codigo || ' · ' || nombre AS ref FROM productos WHERE id = $1`,
  'DELETE /clientes/:id': `SELECT nombre || ' · NIT ' || nit AS ref FROM clientes WHERE id = $1`,
  'DELETE /bancos/:id': `SELECT nombre AS ref FROM bancos WHERE id = $1`,
  'DELETE /categorias/:id': `SELECT nombre AS ref FROM categorias WHERE id = $1`,
  'DELETE /unidades/:id': `SELECT nombre AS ref FROM unidades WHERE id = $1`,
  'DELETE /usuarios/:id': `SELECT nombre || ' · ' || rol AS ref FROM usuarios WHERE id = $1`,
};
