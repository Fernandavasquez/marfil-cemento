import { ConflictException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { Repository } from 'typeorm';
import type { ClientesService } from '../clientes/clientes.service.js';
import type { ProductosService } from '../productos/productos.service.js';
import { RolUsuario, type Usuario } from '../usuarios/entities/usuario.entity.js';
import { CreateFacturaDto } from './dto/create-factura.dto.js';
import type { Factura } from './entities/factura.entity.js';
import { FacturaPolicy } from './factura.policy.js';
import { aplicarAnticipos } from './anticipos.js';
import { repartir } from './reparto.js';
import { FacturasService, textoFactura } from './facturas.service.js';

const usuario = { id: 'u1', rol: RolUsuario.CAJA } as Usuario;
const productos = {
  a: { id: 'a', nombre: 'Cemento UGC', activo: true },
  b: { id: 'b', nombre: 'Cal Horcalsa', activo: true },
  x: { id: 'x', nombre: 'Hierro 8 mm', activo: false },
};

const crear = ({ existente = null as object | null, cliente = { id: 'c1', nombre: 'Ferretería', activo: true } } = {}) => {
  const repo = {
    findOne: vi.fn(async (opciones: { where: { id?: string } }) =>
      opciones.where.id ? { id: 'f1', serie: 'A', numero: '7', fecha: '2026-12-01', total: 500, estado: 'vigente' } : existente,
    ),
    manager: {
      query: vi.fn(async (..._args: unknown[]) => [] as object[]),
      transaction: vi.fn(async (fn: (m: unknown) => unknown) => fn({ getRepository: () => repo, query: repo.manager.query })),
    },
    create: vi.fn((d: object) => d),
    save: vi.fn(async (d: object) => ({ ...d, id: 'f1' })),
    update: vi.fn(async (..._args: unknown[]) => ({ affected: 1 })),
  };
  const service = new FacturasService(
    repo as unknown as Repository<Factura>,
    { findOne: vi.fn(async () => cliente) } as unknown as ClientesService,
    { findOne: vi.fn(async (id: keyof typeof productos) => productos[id]) } as unknown as ProductosService,
  );
  return { repo, service };
};

const base = { numero: '1234', fecha: '2026-12-15', clienteId: 'c1' };

describe('FacturasService.create', () => {
  it('calcula subtotales y total en centavos, y limpia serie y número', async () => {
    const { repo, service } = crear();
    await service.create(
      {
        ...base,
        serie: ' a1b2 ',
        numero: ' 0045 ',
        lineas: [
          { productoId: 'a', cantidad: 7, precioUnitario: 1.005 },
          { productoId: 'b', cantidad: 3, precioUnitario: 85.5 },
        ],
        observaciones: '  Pagó en efectivo ',
      },
      usuario,
    );
    expect(repo.save.mock.calls[0][0]).toMatchObject({
      serie: 'A1B2',
      numero: '0045',
      total: 263.54,
      observaciones: 'Pagó en efectivo',
      lineas: [
        expect.objectContaining({ cantidad: 7, subtotal: 7.04 }),
        expect.objectContaining({ cantidad: 3, subtotal: 256.5 }),
      ],
    });
  });

  it('no deja repetir serie y número', async () => {
    const { repo, service } = crear({ existente: { id: 'otra' } });
    await expect(service.create({ ...base, serie: 'A', lineas: [{ productoId: 'a', cantidad: 1, precioUnitario: 1 }] }, usuario)).rejects.toThrow(ConflictException);
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('rechaza materia prima repetida o desactivada, cliente desactivado y fecha futura', async () => {
    const { service, repo } = crear();
    const l = (productoId: string) => ({ productoId, cantidad: 1, precioUnitario: 10 });
    await expect(service.create({ ...base, lineas: [l('a'), l('a')] }, usuario)).rejects.toThrow(/repetida/);
    await expect(service.create({ ...base, lineas: [l('x')] }, usuario)).rejects.toThrow(/desactivada/);
    await expect(service.create({ ...base, fecha: '2999-01-01', lineas: [l('a')] }, usuario)).rejects.toThrow(/futura/);
    const inactivo = crear({ cliente: { id: 'c1', nombre: 'Viejo', activo: false } });
    await expect(inactivo.service.create({ ...base, lineas: [l('a')] }, usuario)).rejects.toThrow(/desactivado/);
    expect(repo.save).not.toHaveBeenCalled();
  });
});

describe('FacturasService.anular', () => {
  const admin = { id: 'adm' } as Usuario;
  const preparar = ({ estado = 'vigente', pagado = '0', cerrado = false, existe = true } = {}) => {
    const { repo, service } = crear();
    const factura = { id: 'f1', serie: 'A', numero: '7', fecha: '2026-12-01', total: 500, estado };
    const manager = {
      findOne: vi.fn(async (..._args: unknown[]) => (existe ? factura : null)),
      query: vi.fn(async (sql: string) => (sql.includes('cierres_mes') ? (cerrado ? [{}] : []) : [{ pagado }])),
      update: vi.fn(async (..._args: unknown[]) => ({ affected: 1 })),
    };
    repo.manager.transaction.mockImplementation(async (fn) => fn(manager));
    return { manager, service };
  };

  it('marca anulada con motivo y quién la anuló', async () => {
    const { manager, service } = preparar();
    await service.anular('f1', '  Error en el NIT ', admin);
    expect(manager.update.mock.calls[0][1]).toEqual({ id: 'f1' });
    expect(manager.update.mock.calls[0][2]).toMatchObject({ estado: 'anulada', motivoAnulacion: 'Error en el NIT', anuladaPor: { id: 'adm' } });
  });

  it('bloquea la factura antes de sumar sus cobros', async () => {
    const { manager, service } = preparar();
    await service.anular('f1', 'error', admin);
    expect(manager.findOne.mock.calls[0][1]).toMatchObject({ lock: { mode: 'pessimistic_write' } });
    const suma = manager.query.mock.calls.findIndex(([sql]) => sql.includes('FROM cobros'));
    expect(manager.findOne.mock.invocationCallOrder[0]).toBeLessThan(manager.query.mock.invocationCallOrder[suma]!);
  });

  it('no deja anular con cobros vigentes, ya anulada, en mes cerrado, inexistente o sin motivo', async () => {
    const casos = [
      [preparar({ pagado: '200.50' }), 'error', /A-7 tiene cobros por Q200.50: anúlalos primero/],
      [preparar({ estado: 'anulada' }), 'otra vez', /ya estaba anulada/],
      [preparar({ cerrado: true }), 'error', /está cerrado/],
      [preparar({ existe: false }), 'error', /no encontrada/],
      [preparar(), '   ', /Escribe el motivo/],
    ] as const;
    for (const [{ manager, service }, motivo, mensaje] of casos) {
      await expect(service.anular('f1', motivo, admin)).rejects.toThrow(mensaje);
      expect(manager.update).not.toHaveBeenCalled();
    }
  });
});

describe('textoFactura', () => {
  it('une serie y número', () => {
    expect(textoFactura({ serie: 'A1', numero: '45' })).toBe('A1-45');
    expect(textoFactura({ serie: '', numero: '45' })).toBe('45');
  });
});

describe('CreateFacturaDto', () => {
  const uuid = 'b3f1c1e2-1d2a-4c3b-9a8f-0e1d2c3b4a5f';
  const errores = (d: object) => validate(plainToInstance(CreateFacturaDto, d)).then((e) => e.map((x) => x.property));
  it('pide número, fecha, cliente y líneas con precio mayor que cero', async () => {
    expect(await errores({ ...base, clienteId: uuid, lineas: [{ productoId: uuid, cantidad: 2, precioUnitario: 74.48 }] })).toEqual([]);
    expect(await errores({ numero: '', fecha: 'hoy', clienteId: 'x', lineas: [] })).toEqual(['numero', 'fecha', 'clienteId', 'lineas']);
    expect(await errores({ ...base, clienteId: uuid, lineas: [{ productoId: uuid, cantidad: 2, precioUnitario: 0 }] })).toEqual(['lineas']);
  });
});

describe('FacturaPolicy', () => {
  const policy = new FacturaPolicy();
  const con = (rol: RolUsuario) => ({ rol }) as Usuario;
  it('vendedor y caja registran; secretaria solo ve; bodeguero no ve; solo admin anula', () => {
    expect(policy.registrar(con(RolUsuario.VENDEDOR))).toBe(true);
    expect(policy.registrar(con(RolUsuario.CAJA))).toBe(true);
    expect(policy.registrar(con(RolUsuario.SECRETARIA))).toBe(false);
    expect(policy.ver(con(RolUsuario.SECRETARIA))).toBe(true);
    expect(policy.ver(con(RolUsuario.BODEGUERO))).toBe(false);
    expect(policy.anular(con(RolUsuario.CAJA))).toBe(false);
    expect(policy.anular(con(RolUsuario.ADMIN))).toBe(true);
  });
});

describe('armarResumen (despachado contra facturado)', () => {
  const fila = (c: string, p: string, despachado: number, facturado: number, monto: number, precioVenta = 85.5) => ({
    clienteId: c, clienteNombre: `Cliente ${c}`, clienteNit: 'C/F', productoId: p, productoCodigo: p, productoNombre: `Prod ${p}`,
    precioVenta, despachado, facturado, montoFacturado: monto,
  });

  it('calcula por facturar en cantidad y en quetzales, y suma por cliente y en total', async () => {
    const { armarResumen } = await import('./resumen.js');
    const r = armarResumen([
      fila('a', 'MP-1', 120, 100, 8550),
      fila('a', 'MP-2', 20, 20, 1000, 50),
      fila('b', 'MP-1', 10, 30, 2565),
      fila('b', 'MP-3', 5, 0, 0, 0),
    ]);
    const a = r.clientes.find((c) => c.id === 'a')!;
    expect(a.productos[0]).toMatchObject({ porFacturar: 20, montoPorFacturar: 1710 });
    expect(a).toMatchObject({ montoFacturado: 9550, montoPorFacturar: 1710, sinPrecio: false });
    const b = r.clientes.find((c) => c.id === 'b')!;
    // Facturó de más (−20): no suma a "por facturar". El producto sin precio se marca.
    expect(b.productos[0]).toMatchObject({ porFacturar: -20, montoPorFacturar: 0 });
    expect(b).toMatchObject({ montoPorFacturar: 0, sinPrecio: true });
    expect(r).toMatchObject({ montoFacturado: 12115, montoPorFacturar: 1710 });
    expect(r.clientes[0].id).toBe('a');
  });
});

describe('estadísticas del inicio', () => {
  it('toma 12 meses cruzando el año y rellena con cero los meses sin ventas', async () => {
    const { completarMeses, ultimosMeses } = await import('./estadisticas.js');
    const meses = ultimosMeses('2027-02', 12);
    expect([meses[0], meses.at(-1), meses.length]).toEqual(['2026-03', '2027-02', 12]);
    const r = completarMeses(['2026-11', '2026-12'], [{ mes: '2026-12', facturado: '1500.50', sinFactura: '80', cobrado: '200', facturas: 3 }]);
    expect(r).toEqual([
      { mes: '2026-11', facturado: 0, sinFactura: 0, cobrado: 0, facturas: 0 },
      { mes: '2026-12', facturado: 1500.5, sinFactura: 80, cobrado: 200, facturas: 3 },
    ]);
  });
});

describe('facturas ligadas a salidas', () => {
  // En cada caso la 1.ª consulta es la del mes cerrado (ninguno).
  const linea = [{ productoId: 'a', cantidad: 1, precioUnitario: 1 }];
  const salida = (id: string, cliente = 'c1', numero = 10) => ({ id, numero, fecha: `2026-12-${numero}`, cliente_id: cliente, con_factura: true });

  const deLinea = (s: string, cantidad: number, facturado = 0) => ({ salida_id: s, linea_id: `l-${s}`, producto_id: 'a', cantidad, facturado: String(facturado) });

  it('guarda el enlace y reparte la cantidad, la salida más antigua primero', async () => {
    const { repo, service } = crear();
    repo.manager.query
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([salida('s2', 'c1', 11), salida('s1')])
      .mockResolvedValueOnce([deLinea('s2', 50), deLinea('s1', 250, 100)]);
    await service.create({ ...base, lineas: [{ ...linea[0]!, cantidad: 160 }], salidaIds: ['s1', 's2'] }, usuario);
    const cantidades = repo.manager.query.mock.calls.find((c) => String(c[0]).includes('INTO facturas_salidas_lineas'));
    expect(cantidades?.[1]).toEqual(['f1', ['l-s1', 'l-s2'], [150, 10]]);
    const insertar = repo.manager.query.mock.calls.find((c) => String(c[0]).includes('INSERT INTO facturas_salidas ('));
    expect(insertar?.[1]).toEqual(['f1', ['s1', 's2']]);
  });

  it('rechaza salidas de otro cliente, repetidas o ya facturadas', async () => {
    const otro = crear();
    otro.repo.manager.query.mockResolvedValueOnce([]).mockResolvedValueOnce([salida('s1', 'c2', 7)]);
    await expect(otro.service.create({ ...base, lineas: linea, salidaIds: ['s1'] }, usuario)).rejects.toThrow(/S-000007 es de otro cliente/);

    const repetida = crear();
    await expect(repetida.service.create({ ...base, lineas: linea, salidaIds: ['s1', 's1'] }, usuario)).rejects.toThrow(/repetida/);

    const ocupada = crear();
    ocupada.repo.manager.query
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([salida('s1', 'c1', 3)])
      .mockResolvedValueOnce([deLinea('s1', 1, 1)]);
    await expect(ocupada.service.create({ ...base, lineas: linea, salidaIds: ['s1'] }, usuario)).rejects.toThrow(/S-000003 ya está facturada completa/);
    expect(ocupada.repo.save).not.toHaveBeenCalled();

    const anulada = crear();
    anulada.repo.manager.query.mockResolvedValueOnce([]).mockResolvedValueOnce([{ ...salida('s1', 'c1', 5), estado: 'anulada' }]);
    await expect(anulada.service.create({ ...base, lineas: linea, salidaIds: ['s1'] }, usuario)).rejects.toThrow(/S-000005 está anulada/);

    const borrada = crear();
    borrada.repo.manager.query.mockResolvedValueOnce([]).mockResolvedValueOnce([]); // mes abierto; ninguna salida
    await expect(borrada.service.create({ ...base, lineas: linea, salidaIds: ['s1'] }, usuario)).rejects.toThrow(/ya no existe/);
  });

  it('no deja pasar de lo que falta, facturar otra materia prima ni marcar una salida de más', () => {
    const f = (cantidad: number, productoId = 'a') => [{ productoId, nombre: 'Cemento UGC', cantidad }];
    const s = (numero: number, cantidad: number, facturado = 0) => ({
      id: `s${numero}`,
      numero,
      lineas: [{ salidaId: `s${numero}`, lineaId: `l${numero}`, productoId: 'a', cantidad, facturado }],
    });
    expect(repartir(f(100), [s(1, 250)])).toEqual({ reparto: [{ lineaId: 'l1', cantidad: 100 }] });
    expect(repartir(f(150), [s(1, 250, 100)])).toEqual({ reparto: [{ lineaId: 'l1', cantidad: 150 }] });
    expect(repartir(f(151), [s(1, 250, 100)])).toEqual({ error: expect.stringMatching(/solo faltan 150 .* lleva 151/) });
    expect(repartir(f(1, 'b'), [s(1, 250)])).toEqual({ error: expect.stringMatching(/no tienen Cemento UGC/) });
    expect(repartir(f(100), [s(1, 250), s(2, 2)])).toEqual({ error: expect.stringMatching(/S-000002: desmárcala/) });
  });

  it('a otro nombre: guarda nombre y NIT, sin cambiar quién compró', async () => {
    const { repo, service } = crear();
    repo.manager.query.mockResolvedValueOnce([]).mockResolvedValueOnce([salida('s1')]).mockResolvedValueOnce([deLinea('s1', 1)]);
    await service.create({ ...base, lineas: linea, salidaIds: ['s1'], aNombreDe: ' Ana López ', aNombreNit: '123456-k' }, usuario);
    expect(repo.save.mock.calls[0]![0]).toMatchObject({ aNombreDe: 'Ana López', aNombreNit: '123456K', cliente: { id: 'c1' } });
  });

  it('a otro nombre: exige nombre, NIT válido y la salida de quien compró', async () => {
    const { repo, service } = crear();
    const intento = (d: object) => service.create({ ...base, lineas: linea, salidaIds: ['s1'], ...d }, usuario);
    await expect(intento({ aNombreNit: 'C/F' })).rejects.toThrow(/Ingresa el nombre/);
    await expect(intento({ aNombreDe: 'Ana' })).rejects.toThrow(/Ingresa el NIT/);
    await expect(intento({ aNombreDe: 'Ana', aNombreNit: 'abc' })).rejects.toThrow(/no es válido/);
    await expect(intento({ aNombreDe: 'Ana', aNombreNit: 'C/F', salidaIds: [] })).rejects.toThrow(/marca la salida de quien compró/);
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('pasa a la factura lo pagado al salir, sin pasar de su total', async () => {
    expect(aplicarAnticipos(100, [{ id: 'x', monto: 60 }, { id: 'y', monto: 60.5 }, { id: 'z', monto: 5 }])).toEqual([
      { id: 'x', monto: 60, resto: 0 },
      { id: 'y', monto: 40, resto: 20.5 },
    ]);
    const { repo, service } = crear();
    repo.manager.query.mockImplementation(async (sql: unknown) => {
      const q = String(sql);
      if (q.includes('FROM salidas WHERE')) return [salida('s1')];
      if (q.includes('linea_id')) return [deLinea('s1', 5)];
      return q.startsWith('SELECT id, monto FROM cobros') ? [{ id: 'p1', monto: '3.00' }] : [];
    });
    await service.create({ ...base, lineas: linea, salidaIds: ['s1'] }, usuario);
    const con = (t: string) => repo.manager.query.mock.calls.find((c) => String(c[0]).includes(t))?.[1];
    expect(con('INSERT INTO cobros')).toEqual(['p1', 2]);
    expect(con('UPDATE cobros')).toEqual(['p1', 'f1', 1]);
  });

  it('valida la lista de salidas en el DTO', async () => {
    const dto = plainToInstance(CreateFacturaDto, { ...base, lineas: linea, salidaIds: ['no-es-uuid'] });
    const errores = await validate(dto);
    expect(errores.map((e) => e.property)).toContain('salidaIds');
  });
});
