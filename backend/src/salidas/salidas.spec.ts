import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { Repository } from 'typeorm';
import type { ClientesService } from '../clientes/clientes.service.js';
import type { InventarioService } from '../inventario/inventario.service.js';
import type { ProductosService } from '../productos/productos.service.js';
import { RolUsuario, type Usuario } from '../usuarios/entities/usuario.entity.js';
import { CreateSalidaDto } from './dto/create-salida.dto.js';
import type { Salida } from './entities/salida.entity.js';
import { SalidaPolicy } from './salida.policy.js';
import { SalidasService } from './salidas.service.js';

const usuario = { id: 'u1', rol: RolUsuario.BODEGUERO } as Usuario;
const productos = {
  a: { id: 'a', nombre: 'Cemento UGC', activo: true },
  b: { id: 'b', nombre: 'Cal Horcalsa', activo: true },
  x: { id: 'x', nombre: 'Hierro 8 mm', activo: false },
};

const crear = (cliente = { id: 'c1', nombre: 'Ferretería', activo: true }) => {
  const manager = {
    create: vi.fn((_: unknown, d: object) => d),
    save: vi.fn(async (d: object) => ({ ...d, id: 's1' })),
  };
  const repo = {
    findOne: vi.fn(async () => ({ id: 's1' })),
    manager: { transaction: vi.fn(async (fn: (m: unknown) => unknown) => fn(manager)) },
  };
  const inventario = { mover: vi.fn(async (..._args: unknown[]) => ({})) };
  const service = new SalidasService(
    repo as unknown as Repository<Salida>,
    { findOne: vi.fn(async () => cliente) } as unknown as ClientesService,
    { findOne: vi.fn(async (id: keyof typeof productos) => productos[id]) } as unknown as ProductosService,
    inventario as unknown as InventarioService,
  );
  return { manager, inventario, service };
};

const base = { fecha: '2026-12-15', clienteId: 'c1' };

describe('SalidasService.create', () => {
  it('guarda la salida y resta cada materia prima en la misma transacción', async () => {
    const { manager, inventario, service } = crear();
    await service.create({ ...base, lineas: [{ productoId: 'b', cantidad: 5 }, { productoId: 'a', cantidad: 40 }], observaciones: '  Piloto Juan ' }, usuario);
    expect(manager.save.mock.calls[0][0]).toMatchObject({ fecha: '2026-12-15', observaciones: 'Piloto Juan' });
    expect(inventario.mover.mock.calls.map((c) => c[1])).toEqual([
      expect.objectContaining({ productoId: 'a', cantidad: -40, tipo: 'salida', salidaId: 's1' }),
      expect.objectContaining({ productoId: 'b', cantidad: -5 }),
    ]);
  });

  it('rechaza materia prima repetida o desactivada, cliente desactivado y fecha futura', async () => {
    const { service, inventario } = crear();
    await expect(service.create({ ...base, lineas: [{ productoId: 'a', cantidad: 1 }, { productoId: 'a', cantidad: 2 }] }, usuario)).rejects.toThrow(/repetida/);
    await expect(service.create({ ...base, lineas: [{ productoId: 'x', cantidad: 1 }] }, usuario)).rejects.toThrow(/desactivada/);
    await expect(service.create({ ...base, fecha: '2999-01-01', lineas: [{ productoId: 'a', cantidad: 1 }] }, usuario)).rejects.toThrow(/futura/);
    const inactivo = crear({ id: 'c1', nombre: 'Viejo', activo: false });
    await expect(inactivo.service.create({ ...base, lineas: [{ productoId: 'a', cantidad: 1 }] }, usuario)).rejects.toThrow(/desactivado/);
    expect(inventario.mover).not.toHaveBeenCalled();
  });
});

describe('CreateSalidaDto', () => {
  const errores = (d: object) => validate(plainToInstance(CreateSalidaDto, d)).then((e) => e.map((x) => x.property));
  it('pide fecha, cliente y al menos una línea con cantidad entera positiva', async () => {
    expect(await errores({ ...base, clienteId: 'b3f1c1e2-1d2a-4c3b-9a8f-0e1d2c3b4a5f', lineas: [{ productoId: 'b3f1c1e2-1d2a-4c3b-9a8f-0e1d2c3b4a5f', cantidad: 3 }] })).toEqual([]);
    expect(await errores({ fecha: '15/12/2026', clienteId: 'x', lineas: [] })).toEqual(['fecha', 'clienteId', 'lineas']);
    expect(await errores({ ...base, clienteId: 'b3f1c1e2-1d2a-4c3b-9a8f-0e1d2c3b4a5f', lineas: [{ productoId: 'b3f1c1e2-1d2a-4c3b-9a8f-0e1d2c3b4a5f', cantidad: 1.5 }] })).toEqual(['lineas']);
  });
});

describe('SalidaPolicy', () => {
  const policy = new SalidaPolicy();
  const con = (rol: RolUsuario) => ({ rol }) as Usuario;
  it('bodeguero y admin registran; todos ven; solo admin anula', () => {
    expect(policy.registrar(con(RolUsuario.BODEGUERO))).toBe(true);
    expect(policy.registrar(con(RolUsuario.CAJA))).toBe(false);
    expect(policy.ver(con(RolUsuario.VENDEDOR))).toBe(true);
    expect(policy.anular(con(RolUsuario.BODEGUERO))).toBe(false);
    expect(policy.anular(con(RolUsuario.ADMIN))).toBe(true);
  });
});
