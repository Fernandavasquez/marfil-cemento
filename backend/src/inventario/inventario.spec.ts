import { BadRequestException } from '@nestjs/common';
import type { EntityManager, Repository } from 'typeorm';
import { RolUsuario, type Usuario } from '../usuarios/entities/usuario.entity.js';
import { TipoMovimiento, type MovimientoInventario } from './entities/movimiento-inventario.entity.js';
import { InventarioPolicy } from './inventario.policy.js';
import { InventarioService } from './inventario.service.js';

const usuario = { id: 'u1', rol: RolUsuario.ADMIN } as Usuario;

/** Simula el UPDATE condicional: solo cambia si la existencia no queda negativa. */
const crearManager = (stockInicial: number) => {
  let stock = stockInicial;
  const execute = vi.fn(async () => {
    const cambio = qb.params.cantidad as number;
    if (stock + cambio < 0) return { affected: 0, raw: [] };
    stock += cambio;
    return { affected: 1, raw: [{ stock }] };
  });
  const qb = {
    params: {} as Record<string, unknown>,
    update: () => qb,
    set: () => qb,
    where: (_: string, p: Record<string, unknown>) => ((qb.params = p), qb),
    returning: () => qb,
    execute,
  };
  const manager = {
    // Ningún mes cerrado.
    query: vi.fn(async (..._args: unknown[]) => [] as unknown[]),
    createQueryBuilder: () => qb,
    findOneBy: vi.fn(async () => ({ id: 'p1', nombre: 'Cemento UGC', stock })),
    findOne: vi.fn(async () => ({ id: 'p1', nombre: 'Cemento UGC', stock })),
    create: vi.fn((_: unknown, d: object) => d),
    save: vi.fn(async (d: object) => d),
  };
  return { manager, stock: () => stock };
};

const servicio = (manager: object) =>
  new InventarioService({
    manager: { transaction: (fn: (m: unknown) => unknown) => fn(manager) },
  } as unknown as Repository<MovimientoInventario>);

describe('InventarioService.mover', () => {
  it('resta y anota la existencia que queda', async () => {
    const { manager, stock } = crearManager(100);
    const mov = await servicio(manager).mover(manager as unknown as EntityManager, {
      productoId: 'p1', cantidad: -30, tipo: TipoMovimiento.SALIDA, fecha: '2026-12-15', usuario, salidaId: 's1',
    });
    expect(stock()).toBe(70);
    expect(mov).toMatchObject({ cantidad: -30, stockResultante: 70, tipo: 'salida', salida: { id: 's1' } });
  });

  it('no deja sacar más de lo que hay', async () => {
    const { manager, stock } = crearManager(20);
    await expect(
      servicio(manager).mover(manager as unknown as EntityManager, {
        productoId: 'p1', cantidad: -21, tipo: TipoMovimiento.SALIDA, fecha: '2026-12-15', usuario,
      }),
    ).rejects.toThrow(/No hay suficiente Cemento UGC: hay 20 y se quieren sacar 21/);
    expect(stock()).toBe(20);
    expect(manager.save).not.toHaveBeenCalled();
  });
});

describe('InventarioService.mover con fecha pasada', () => {
  it('no deja sacar lo que ese día no había, aunque hoy alcance', async () => {
    const { manager } = crearManager(198);
    manager.query.mockImplementation(async () => [{ dia: '15/11/2026', saldo: '40' }]);
    const sacar = (cantidad: number) =>
      servicio(manager).mover(manager as unknown as EntityManager, { productoId: 'p1', cantidad, tipo: TipoMovimiento.SALIDA, fecha: '2026-11-15', usuario });
    await expect(sacar(-41)).rejects.toThrow(/el 15\/11\/2026 solo había 40/);
    expect(manager.save).not.toHaveBeenCalled();
    await expect(sacar(-40)).resolves.toMatchObject({ cantidad: -40 });
  });
});

describe('InventarioService.ajustar (conteo físico)', () => {
  it('anota la diferencia entre lo contado y lo del sistema', async () => {
    const { manager, stock } = crearManager(1500);
    const mov = await servicio(manager).ajustar({ productoId: 'p1', existencia: 1541, fecha: '2026-12-01', motivo: 'Inventario inicial' }, usuario);
    expect(stock()).toBe(1541);
    expect(mov).toMatchObject({ tipo: 'ajuste', cantidad: 41, stockResultante: 1541, motivo: 'Inventario inicial' });
  });

  it('con fecha pasada compara con lo que había ese día, no con lo de hoy', async () => {
    // Hoy hay 198: después del día 1 entraron 500 y salieron 302 (+198). Ese día había 0.
    const { manager, stock } = crearManager(198);
    manager.query.mockImplementation(async (sql: unknown) => (String(sql).includes('movido') ? [{ movido: '198' }] : []));
    const mov = await servicio(manager).ajustar({ productoId: 'p1', existencia: 1000, fecha: '2026-12-01' }, usuario);
    expect(mov).toMatchObject({ cantidad: 1000 });
    expect(stock()).toBe(1198);
  });

  it('avisa si no hay nada que ajustar o la fecha es futura', async () => {
    const { manager } = crearManager(10);
    await expect(servicio(manager).ajustar({ productoId: 'p1', existencia: 10 }, usuario)).rejects.toThrow(/nada que ajustar/);
    await expect(servicio(manager).ajustar({ productoId: 'p1', existencia: 5, fecha: '2999-01-01' }, usuario)).rejects.toThrow(BadRequestException);
  });
});

describe('InventarioPolicy', () => {
  it('todos ven; solo el admin ajusta', () => {
    const policy = new InventarioPolicy();
    expect(policy.ver({ rol: RolUsuario.VENDEDOR } as Usuario)).toBe(true);
    expect(policy.ajustar({ rol: RolUsuario.BODEGUERO } as Usuario)).toBe(false);
    expect(policy.ajustar({ rol: RolUsuario.ADMIN } as Usuario)).toBe(true);
  });
});
