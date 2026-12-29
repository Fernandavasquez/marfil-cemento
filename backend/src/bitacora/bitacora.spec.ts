import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { RolUsuario, type Usuario } from '../usuarios/entities/usuario.entity.js';
import { ACCIONES, ANTES_DE_BORRAR, detalleDe, referenciaDe } from './acciones.js';
import { BitacoraPolicy } from './bitacora.policy.js';

/** Todas las rutas que cambian datos, leídas de los controladores. */
function rutasQueCambian(): string[] {
  const src = join(import.meta.dirname, '..');
  const rutas: string[] = [];
  for (const carpeta of readdirSync(src, { withFileTypes: true }).filter((d) => d.isDirectory())) {
    for (const archivo of readdirSync(join(src, carpeta.name)).filter((a) => a.endsWith('.controller.ts'))) {
      const codigo = readFileSync(join(src, carpeta.name, archivo), 'utf8');
      const base = /@Controller\('([^']*)'\)/.exec(codigo)?.[1] ?? '';
      for (const m of codigo.matchAll(/@(Post|Patch|Put|Delete)\((?:'([^']*)')?\)/g)) {
        rutas.push(`${m[1]!.toUpperCase()} /${base}${m[2] ? `/${m[2]}` : ''}`);
      }
    }
  }
  return rutas;
}

describe('bitácora', () => {
  it('cada ruta que cambia datos tiene su texto (menos entrar y salir)', () => {
    const faltan = rutasQueCambian().filter((r) => !ACCIONES[r] && !['POST /auth/login', 'POST /auth/logout'].includes(r));
    expect(faltan).toEqual([]);
  });

  it('los borrados tienen cómo describir el documento antes de borrarlo', () => {
    for (const clave of Object.keys(ANTES_DE_BORRAR)) expect(ACCIONES[clave]).toBeDefined();
  });

  it('arma la referencia de facturas, cobros y pedidos', () => {
    const cliente = { nombre: 'Ferretería' };
    expect(referenciaDe('POST /facturas/:id/anular', { serie: 'A', numero: '12', cliente, total: 1500.5 }, { motivo: 'x' }, {})).toBe(
      'Factura A-12 · Ferretería · Q1,500.50',
    );
    expect(referenciaDe('POST /cobros', { monto: 250, factura: { serie: '', numero: '7', cliente } }, null, {})).toBe('Q250.00 · factura 7 · Ferretería');
    expect(referenciaDe('POST /cobros', { monto: 250, factura: null, salida: { numero: 8, cliente } }, null, {})).toBe('Q250.00 · salida 8 · Ferretería');
    expect(detalleDe('PATCH /salidas/:id/factura', { conFactura: false })).toBe('Sin factura');
    expect(referenciaDe('POST /notas-entrada/:id/liberar', { numeroPedido: '9900010' }, null, {})).toBe('Pedido 9900010');
    expect(referenciaDe('PATCH /productos/minimos', null, { minimos: [{}, {}] }, {})).toBe('2 materias primas');
    expect(referenciaDe('DELETE /cierres/:mes', null, null, { mes: '2026-10' })).toBe('octubre 2026');
  });

  it('el detalle guarda el motivo y los campos cambiados, nunca contraseñas', () => {
    expect(detalleDe('POST /facturas/:id/anular', { motivo: 'Error en el NIT' })).toBe('Motivo: Error en el NIT');
    expect(detalleDe('POST /notas-entrada/:id/liberar', { piloto: 'Juan', placa: 'C-1', destino: 'Bodega' })).toBe('Recogió: Juan · Placa: C-1 · Destino: Bodega');
    expect(detalleDe('PATCH /usuarios/:id', { nombre: 'Ana', password: 'secreta', activo: false })).toBe('Lo desactivó · Cambió: nombre');
    expect(detalleDe('PATCH /auth/password', { actual: 'a', nueva: 'b' })).toBe('');
  });

  it('solo el administrador ve la bitácora', () => {
    const p = new BitacoraPolicy();
    expect(p.ver({ rol: RolUsuario.ADMIN } as Usuario)).toBe(true);
    expect(p.ver({ rol: RolUsuario.SECRETARIA } as Usuario)).toBe(false);
    expect(p.ver(null)).toBe(false);
  });
});
