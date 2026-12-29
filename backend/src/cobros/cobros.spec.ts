import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { RolUsuario, type Usuario } from '../usuarios/entities/usuario.entity.js';
import { armarCuentas, armarEstadoCuenta, diasEntre, errorMonto, saldoFactura, tramoDe, type FilaCuenta } from './calculo.js';
import { CobroPolicy } from './cobro.policy.js';
import { CobrosService } from './cobros.service.js';
import { FormaCobro } from './entities/cobro.entity.js';
import { CreateCobroDto } from './dto/create-cobro.dto.js';

describe('saldo y monto de un cobro', () => {
  it('calcula el saldo en centavos', () => {
    expect(saldoFactura(1000.1, 999.9)).toBe(0.2);
    expect(saldoFactura(450000, 0)).toBe(450000);
  });

  it('acepta abonos y el pago exacto del saldo', () => {
    expect(errorMonto(250.25, 1000, 0)).toBeNull();
    expect(errorMonto(749.75, 1000, 250.25)).toBeNull();
  });

  it('no deja cobrar más del saldo ni una factura pagada', () => {
    expect(errorMonto(749.76, 1000, 250.25)).toMatch(/mayor que el saldo.*749\.75/);
    expect(errorMonto(1, 1000, 1000)).toBe('La factura ya está pagada');
    expect(errorMonto(0, 1000, 0)).toMatch(/mayor que cero/);
    expect(errorMonto(1, 1000, 1000, 'salida')).toBe('La salida ya está pagada');
  });
});

describe('antigüedad', () => {
  it('cuenta los días y los pone en su tramo', () => {
    expect(diasEntre('2026-11-01', '2026-12-16')).toBe(45);
    expect(diasEntre('2026-02-28', '2026-03-01')).toBe(1);
    expect([0, 30, 31, 60, 61, 90, 91].map(tramoDe)).toEqual(['0-30', '0-30', '31-60', '31-60', '61-90', '61-90', 'mas-90']);
  });
});

describe('armarCuentas', () => {
  const fila = (cliente: string, numero: string, fecha: string, total: number, pagado: number): FilaCuenta => ({
    cliente_id: cliente,
    cliente_nombre: `Cliente ${cliente}`,
    cliente_nit: null,
    tipo: 'factura',
    documento_id: `${cliente}-${numero}`,
    serie: '',
    numero,
    fecha,
    total: String(total),
    pagado: String(pagado),
  });

  it('agrupa por cliente, quita las pagadas y suma por tramo', () => {
    const r = armarCuentas(
      [
        fila('a', '2', '2026-12-10', 1000, 400),
        fila('a', '1', '2026-08-01', 300.1, 0),
        fila('a', '3', '2026-12-01', 500, 500),
        fila('b', '9', '2026-11-01', 5000, 0),
      ],
      '2026-12-16',
    );
    expect(r.saldo).toBe(5900.1);
    expect(r.tramos).toEqual({ '0-30': 600, '31-60': 5000, '61-90': 0, 'mas-90': 300.1 });
    expect(r.clientes.map((c) => [c.cliente.id, c.saldo])).toEqual([['b', 5000], ['a', 900.1]]);
    const a = r.clientes[1]!;
    expect(a.facturas.map((f) => [f.numero, f.saldo, f.dias, f.tramo])).toEqual([
      ['1', 300.1, 137, 'mas-90'],
      ['2', 600, 6, '0-30'],
    ]);
  });

  it('sin deudas devuelve todo en cero', () => {
    expect(armarCuentas([], '2026-12-16')).toEqual({ corte: '2026-12-16', saldo: 0, tramos: { '0-30': 0, '31-60': 0, '61-90': 0, 'mas-90': 0 }, clientes: [] });
  });
});

describe('CobrosService.create a una salida sin factura', () => {
  const crear = (salida: object | null, total = '1000', pagado = '0') => {
    const manager = {
      findOne: vi.fn(async () => salida),
      query: vi.fn(async (sql: string) => (sql.includes('salidas_lineas') ? [{ total }] : sql.includes('FROM cobros') ? [{ pagado }] : [])),
      create: vi.fn((_: unknown, d: object) => d),
      save: vi.fn(async (d: object) => ({ ...d, id: 'co1' })),
    };
    const repo = { manager: { transaction: (fn: (m: unknown) => unknown) => fn(manager) } };
    const service = new CobrosService(repo as never, {} as never, {} as never);
    vi.spyOn(service, 'findOne').mockResolvedValue({} as never);
    return { manager, service };
  };
  const salida = { id: 's1', numero: 8, fecha: '2026-12-10', estado: 'vigente', conFactura: false };
  const dto = { salidaId: 's1', fecha: '2026-12-15', monto: 400, forma: FormaCobro.EFECTIVO };
  const u = { id: 'u1' } as Usuario;

  it('bloquea la salida y liga el cobro a ella', async () => {
    const { manager, service } = crear(salida);
    await service.create(dto, u);
    expect(manager.findOne).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ lock: { mode: 'pessimistic_write' } }));
    expect(manager.save.mock.calls[0][0]).toMatchObject({ salida: { id: 's1' }, monto: 400 });
    expect(manager.save.mock.calls[0][0]).not.toHaveProperty('factura');
  });

  it('rechaza la que lleva factura, la anulada, pasar del saldo, fecha anterior y mandar las dos o ninguna', async () => {
    const casos = [
      [crear({ ...salida, conFactura: true }), dto, /S-000008 es con factura/],
      [crear({ ...salida, estado: 'anulada' }), dto, /S-000008 está anulada/],
      [crear(null), dto, /no existe/],
      [crear(salida, '1000', '700'), dto, /mayor que el saldo de la salida .*300\.00.*S-000008/],
      [crear(salida), { ...dto, fecha: '2026-12-09' }, /anterior a la de la salida/],
      [crear(salida), { ...dto, facturaId: 'f1' }, /solo una/],
      [crear(salida), { ...dto, salidaId: undefined }, /solo una/],
    ] as const;
    for (const [{ manager, service }, d, mensaje] of casos) {
      await expect(service.create(d, u)).rejects.toThrow(mensaje);
      expect(manager.save).not.toHaveBeenCalled();
    }
  });
});

describe('CreateCobroDto', () => {
  const errores = async (datos: object) =>
    (await validate(plainToInstance(CreateCobroDto, datos))).flatMap((e) => Object.values(e.constraints ?? {}));
  const base = { facturaId: '0b6d6c2e-6f55-4d8e-9d3e-2a6f2b1c9e10', fecha: '2026-12-15', monto: 100, forma: 'efectivo' };

  it('acepta un cobro válido', async () => {
    expect(await errores(base)).toEqual([]);
  });

  it('rechaza monto en cero, más de 2 decimales y forma desconocida', async () => {
    expect(await errores({ ...base, monto: 0 })).toContain('El monto debe ser mayor que cero');
    expect(await errores({ ...base, monto: 1.005 })).toContain('El monto admite hasta 2 decimales');
    expect((await errores({ ...base, forma: 'tarjeta' })).join()).toMatch(/forma debe ser/);
  });
});

describe('CobroPolicy', () => {
  const policy = new CobroPolicy();
  const con = (rol: RolUsuario) => ({ rol }) as Usuario;
  it('caja y secretaria registran; solo el admin anula; el bodeguero no ve', () => {
    expect(policy.registrar(con(RolUsuario.CAJA))).toBe(true);
    expect(policy.registrar(con(RolUsuario.SECRETARIA))).toBe(true);
    expect(policy.registrar(con(RolUsuario.VENDEDOR))).toBe(false);
    expect(policy.anular(con(RolUsuario.CAJA))).toBe(false);
    expect(policy.anular(con(RolUsuario.ADMIN))).toBe(true);
    expect(policy.ver(con(RolUsuario.BODEGUERO))).toBe(false);
    expect(policy.ver(con(RolUsuario.VENDEDOR))).toBe(true);
  });
});

describe('armarEstadoCuenta', () => {
  it('parte del saldo anterior y lleva el saldo corrido; el mismo día va primero la factura', () => {
    const r = armarEstadoCuenta(1000, [
      { fecha: '2026-12-05', tipo: 'cobro', documento: '7', detalle: 'Pago', cargo: 0, abono: 300.25 },
      { fecha: '2026-12-05', tipo: 'factura', documento: '8', detalle: 'Factura', cargo: 500.1, abono: 0 },
      { fecha: '2026-12-01', tipo: 'cobro', documento: '6', detalle: 'Pago', cargo: 0, abono: 1000 },
    ]);
    expect(r.movimientos.map((m) => [m.fecha, m.tipo, m.saldo])).toEqual([
      ['2026-12-01', 'cobro', 0],
      ['2026-12-05', 'factura', 500.1],
      ['2026-12-05', 'cobro', 199.85],
    ]);
    const s = armarEstadoCuenta(0, [
      { fecha: '2026-12-05', tipo: 'cobro', documento: 'S-000001', detalle: 'Pago', cargo: 0, abono: 50 },
      { fecha: '2026-12-05', tipo: 'salida', documento: 'S-000001', detalle: 'Venta sin factura', cargo: 50, abono: 0 },
    ]);
    expect(s.movimientos.map((m) => [m.tipo, m.saldo])).toEqual([['salida', 50], ['cobro', 0]]);
    expect([r.cargos, r.abonos, r.saldoFinal]).toEqual([500.1, 1300.25, 199.85]);
  });
});
