import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { Repository } from 'typeorm';
import type { ClientesService } from '../clientes/clientes.service.js';
import type { CobrosService } from '../cobros/cobros.service.js';
import type { InventarioService } from '../inventario/inventario.service.js';
import type { ProductosService } from '../productos/productos.service.js';
import { RolUsuario, type Usuario } from '../usuarios/entities/usuario.entity.js';
import { CreateSalidaDto } from './dto/create-salida.dto.js';
import { FormaPagoSalida, type Salida } from './entities/salida.entity.js';
import { SalidaPolicy } from './salida.policy.js';
import { SalidasService } from './salidas.service.js';

const usuario = { id: 'u1', rol: RolUsuario.BODEGUERO } as Usuario;
const productos = {
  a: { id: 'a', nombre: 'Cemento UGC', activo: true, precioVenta: 85 },
  b: { id: 'b', nombre: 'Cal Horcalsa', activo: true, precioVenta: 70 },
  x: { id: 'x', nombre: 'Hierro 8 mm', activo: false },
};

const crear = (cliente = { id: 'c1', nombre: 'Ferretería', activo: true }) => {
  const manager = {
    // Ningún mes cerrado.
    query: vi.fn(async (..._args: unknown[]) => [] as unknown[]),
    create: vi.fn((_: unknown, d: object) => d),
    save: vi.fn(async (d: object) => ({ ...d, id: 's1' })),
    findOne: vi.fn(async (..._args: unknown[]): Promise<object | null> => ({ id: 's1', numero: 8, fecha: '2026-12-10', estado: 'vigente' })),
    find: vi.fn(async (..._args: unknown[]) => [] as unknown[]),
    update: vi.fn(async (..._args: unknown[]) => ({})),
  };
  const repo = {
    findOne: vi.fn(async (): Promise<object> => ({ id: 's1', lineas: [] })),
    manager: { transaction: vi.fn(async (fn: (m: unknown) => unknown) => fn(manager)), query: vi.fn(async () => []) },
  };
  const inventario = { mover: vi.fn(async (..._args: unknown[]) => ({})) };
  const cobros = { registrar: vi.fn(async (..._args: unknown[]) => 'p1') };
  const service = new SalidasService(
    repo as unknown as Repository<Salida>,
    { findOne: vi.fn(async () => cliente) } as unknown as ClientesService,
    { findOne: vi.fn(async (id: keyof typeof productos) => productos[id]) } as unknown as ProductosService,
    inventario as unknown as InventarioService,
    cobros as unknown as CobrosService,
  );
  return { manager, repo, inventario, cobros, service };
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

  it('guarda el precio enviado o, si falta, el precio de venta, con su subtotal', async () => {
    const { manager, service } = crear();
    await service.create({ ...base, lineas: [{ productoId: 'a', cantidad: 7, precioUnitario: 1.005 }, { productoId: 'b', cantidad: 5 }] }, usuario);
    const { lineas } = manager.save.mock.calls[0][0] as Salida;
    expect(lineas.map((l) => [l.precioUnitario, l.subtotal])).toEqual([[1.005, 7.04], [70, 350]]);
  });

  it('calcula el total, y con el precio actual si la salida no tenía precio', async () => {
    const { repo, service } = crear();
    repo.findOne.mockResolvedValueOnce({ id: 's1', lineas: [{ cantidad: 2, precioUnitario: 80, subtotal: 160, producto: productos.a }, { cantidad: 1, precioUnitario: 0, subtotal: 0, producto: productos.b }] });
    expect(await service.findOne('s1')).toMatchObject({ total: 160, precioEstimado: false });
    repo.findOne.mockResolvedValueOnce({ id: 's1', lineas: [{ cantidad: 3, precioUnitario: null, subtotal: null, producto: productos.a }] });
    expect(await service.findOne('s1')).toMatchObject({ total: 255, precioEstimado: true });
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

describe('forma de pago de la salida', () => {
  it('se guarda, y queda vacía si no se indica', async () => {
    const { manager, service } = crear();
    const lineas = [{ productoId: 'a', cantidad: 1 }];
    await service.create({ ...base, lineas, formaPago: FormaPagoSalida.CHEQUE }, usuario);
    await service.create({ ...base, lineas }, usuario);
    expect(manager.save.mock.calls.map((c) => (c[0] as Salida).formaPago)).toEqual(['cheque', null]);
  });

  it('registra lo que paga ahora como cobro de la salida, en la misma transacción', async () => {
    const { manager, cobros, service } = crear();
    const lineas = [{ productoId: 'a', cantidad: 2 }];
    await service.create({ ...base, lineas, formaPago: FormaPagoSalida.EFECTIVO, pago: { monto: 50 } }, usuario);
    expect(cobros.registrar).toHaveBeenCalledWith(
      manager,
      expect.objectContaining({ tipo: 'salida', id: 's1', total: 170 }),
      { fecha: base.fecha, forma: 'efectivo', monto: 50 },
      usuario,
    );
    await service.create({ ...base, lineas, formaPago: FormaPagoSalida.CREDITO }, usuario);
    expect(cobros.registrar).toHaveBeenCalledTimes(1);
    await expect(service.create({ ...base, lineas, formaPago: FormaPagoSalida.CREDITO, pago: { monto: 1 } }, usuario)).rejects.toThrow(/crédito no lleva pago/);
    await expect(service.create({ ...base, lineas, pago: { monto: 1 } }, usuario)).rejects.toThrow(/cómo pagó/);
  });

  it('solo acepta las formas conocidas', async () => {
    const errores = async (formaPago: string) =>
      (await validate(plainToInstance(CreateSalidaDto, { ...base, formaPago, lineas: [] }))).map((e) => e.property);
    expect(await errores('trueque')).toContain('formaPago');
    expect(await errores('credito')).not.toContain('formaPago');
  });
});

describe('salidas facturadas por partes', () => {
  it('"por facturar" incluye las parciales y "facturadas" solo las completas', async () => {
    const { repo, service } = crear();
    const s = (id: string) => ({ id, estado: 'vigente', conFactura: true, lineas: [{ id: `l-${id}`, cantidad: 250, precioUnitario: 1, subtotal: 250, producto: productos.a }] });
    Object.assign(repo, { find: vi.fn(async () => [s('parcial'), s('completa'), s('nada')]) });
    const facturado: Record<string, number> = { parcial: 100, completa: 250, nada: 0 };
    (repo.manager.query as unknown as { mockImplementation: (f: (q: string) => Promise<object[]>) => void }).mockImplementation(async (q) =>
      q.includes('linea_id')
        ? Object.entries(facturado).map(([k, n]) => ({ salida_id: k, linea_id: `l-${k}`, producto_id: 'a', cantidad: 250, facturado: String(n) }))
        : ['parcial', 'completa'].map((k) => ({ salida_id: k, id: 'f1', serie: '', numero: '1' })),
    );
    const no = await service.findAll({ facturada: 'no' });
    expect(no.map((x) => [x.id, x.lineas[0]!.facturado])).toEqual([['parcial', 100], ['nada', 0]]);
    expect((await service.findAll({ facturada: 'si' })).map((x) => x.id)).toEqual(['completa']);
  });
});

describe('salidas sin factura', () => {
  const linea = [{ productoId: 'a', cantidad: 2 }];
  it('por omisión lleva factura; sin factura necesita precio', async () => {
    const { manager, service } = crear();
    await service.create({ ...base, lineas: linea }, usuario);
    await service.create({ ...base, lineas: linea, conFactura: false }, usuario);
    expect(manager.save.mock.calls.map((c) => (c[0] as Salida).conFactura)).toEqual([true, false]);
    await expect(service.create({ ...base, lineas: [{ ...linea[0]!, precioUnitario: 0 }], conFactura: false }, usuario)).rejects.toThrow(/necesita precio/);
    expect(manager.save).toHaveBeenCalledTimes(2);
  });

  it('al pasar a sin factura deja fijo el precio que faltaba', async () => {
    const { manager, service } = crear();
    manager.findOne.mockResolvedValueOnce({ id: 's1', numero: 8, fecha: '2026-12-10', estado: 'vigente', conFactura: true });
    manager.find.mockResolvedValueOnce([{ id: 'l1', cantidad: 3, precioUnitario: null, subtotal: null, producto: productos.a }]);
    await service.cambiarFactura('s1', false);
    expect(manager.update.mock.calls.map((c) => c[2])).toEqual([{ precioUnitario: 85, subtotal: 255 }, { conFactura: false }]);
  });

  it('no cambia ni anula una salida con cobros vigentes, ni cambia una ya facturada', async () => {
    const cobrada = () => {
      const c = crear();
      // Mes abierto, sin factura, con cobros.
      c.manager.query.mockResolvedValueOnce([]).mockResolvedValueOnce([]).mockResolvedValueOnce([{ pagado: '100' }]);
      return c;
    };
    const uno = cobrada();
    await expect(uno.service.cambiarFactura('s1', true)).rejects.toThrow(/S-000008 tiene cobros por/);
    const dos = cobrada();
    await expect(dos.service.anular('s1', 'error', usuario)).rejects.toThrow(/anúlalos primero/);
    const tres = crear();
    tres.manager.query.mockResolvedValueOnce([]).mockResolvedValueOnce([{ salida_id: 's1', id: 'f1', serie: '', numero: '45' }]);
    await expect(tres.service.cambiarFactura('s1', false)).rejects.toThrow(/ya está en la factura 45/);
    for (const c of [uno, dos, tres]) expect(c.manager.update).not.toHaveBeenCalled();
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
    expect(policy.cambiarFactura(con(RolUsuario.BODEGUERO))).toBe(false);
    expect(policy.cambiarFactura(con(RolUsuario.CAJA))).toBe(true);
    expect(policy.anular(con(RolUsuario.ADMIN))).toBe(true);
  });
});

describe('mes cerrado', () => {
  it('no deja registrar una salida con fecha en un mes cerrado', async () => {
    const { manager, service } = crear();
    manager.query.mockResolvedValueOnce([{ '?column?': 1 }]);
    await expect(
      service.create({ fecha: '2026-11-20', clienteId: 'c1', lineas: [{ productoId: 'a', cantidad: 1 }] } as never, { id: 'u1' } as never),
    ).rejects.toThrow(/noviembre 2026 está cerrado: no se puede registrar salidas/);
    expect(manager.save).not.toHaveBeenCalled();
    expect(manager.query).toHaveBeenCalledWith(expect.stringContaining('cierres_mes'), ['2026-11']);
  });
});

describe('SalidasService.anular', () => {
  const admin = { id: 'adm' } as Usuario;

  it('la conserva con su motivo y devuelve la existencia con la fecha de la salida', async () => {
    const { manager, inventario, service } = crear();
    manager.find.mockResolvedValueOnce([{ producto: { id: 'b' }, cantidad: 5 }, { producto: { id: 'a' }, cantidad: 40 }]);
    await service.anular('s1', '  Cliente equivocado ', admin);
    expect(manager.findOne.mock.calls[0][1]).toMatchObject({ lock: { mode: 'pessimistic_write' } });
    expect(manager.update.mock.calls[0][2]).toMatchObject({ estado: 'anulada', motivoAnulacion: 'Cliente equivocado', anuladaPor: { id: 'adm' } });
    expect(inventario.mover.mock.calls.map((c) => c[1])).toEqual([
      expect.objectContaining({ productoId: 'a', cantidad: 40, tipo: 'salida', fecha: '2026-12-10', salidaId: 's1', motivo: 'Cliente equivocado' }),
      expect.objectContaining({ productoId: 'b', cantidad: 5 }),
    ]);
  });

  it('no deja anular si está facturada, ya anulada, en mes cerrado, no existe o falta el motivo', async () => {
    const facturada = crear();
    // 1.º consulta: mes abierto; 2.º: la factura que la cobra.
    facturada.manager.query.mockResolvedValueOnce([]).mockResolvedValueOnce([{ salida_id: 's1', id: 'f1', serie: 'A', numero: '45' }]);
    const anulada = crear();
    anulada.manager.findOne.mockResolvedValueOnce({ id: 's1', numero: 8, fecha: '2026-12-10', estado: 'anulada' });
    const cerrado = crear();
    cerrado.manager.query.mockResolvedValueOnce([{}]);
    const inexistente = crear();
    inexistente.manager.findOne.mockResolvedValueOnce(null);
    const casos = [
      [facturada, 'error', /S-000008 ya está en la factura A-45: anula primero la factura/],
      [anulada, 'error', /S-000008 ya estaba anulada/],
      [cerrado, 'error', /está cerrado/],
      [inexistente, 'error', /no encontrada/],
      [crear(), '  ', /Escribe el motivo/],
    ] as const;
    for (const [{ manager, inventario, service }, motivo, mensaje] of casos) {
      await expect(service.anular('s1', motivo, admin)).rejects.toThrow(mensaje);
      expect(manager.update).not.toHaveBeenCalled();
      expect(inventario.mover).not.toHaveBeenCalled();
    }
  });
});
