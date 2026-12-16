import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { RolUsuario, type Usuario } from '../usuarios/entities/usuario.entity.js';
import { armarCuentas, armarEstadoCuenta, diasEntre, errorMonto, saldoFactura, tramoDe, type FilaCuenta } from './calculo.js';
import { CobroPolicy } from './cobro.policy.js';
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
    factura_id: `${cliente}-${numero}`,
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
    expect([r.cargos, r.abonos, r.saldoFinal]).toEqual([500.1, 1300.25, 199.85]);
  });
});
