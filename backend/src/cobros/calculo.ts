/**
 * Cálculos de cobros sin base de datos: saldo de una factura o salida, antigüedad de la
 * deuda y armado de las cuentas por cobrar por cliente. Todo en centavos enteros.
 */
const centavos = (v: number) => Math.round(v * 100);
const aQ = (c: number) => c / 100;

/** Lo que se cobra: una factura, o una salida que el cliente pidió sin factura. */
export type TipoDocumento = 'factura' | 'salida';

/** Lo que falta pagar de una factura. */
export const saldoFactura = (total: number, pagado: number) => aQ(centavos(total) - centavos(pagado));

/** Mensaje de error si el monto no se puede cobrar; null si está bien. */
export function errorMonto(monto: number, total: number, pagado: number, documento: TipoDocumento = 'factura'): string | null {
  if (centavos(monto) <= 0) return 'El monto debe ser mayor que cero';
  const saldo = centavos(total) - centavos(pagado);
  if (saldo <= 0) return `La ${documento} ya está pagada`;
  if (centavos(monto) > saldo) {
    return `El monto es mayor que el saldo de la ${documento} (Q${aQ(saldo).toLocaleString('es-GT', { minimumFractionDigits: 2 })})`;
  }
  return null;
}

export type Tramo = '0-30' | '31-60' | '61-90' | 'mas-90';
export const TRAMOS: Tramo[] = ['0-30', '31-60', '61-90', 'mas-90'];

/** Días entre dos fechas AAAA-MM-DD. */
export function diasEntre(desde: string, hasta: string): number {
  return Math.round((Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / 86_400_000);
}

export function tramoDe(dias: number): Tramo {
  if (dias <= 30) return '0-30';
  if (dias <= 60) return '31-60';
  if (dias <= 90) return '61-90';
  return 'mas-90';
}

export interface FilaCuenta {
  cliente_id: string;
  cliente_nombre: string;
  cliente_nit: string | null;
  tipo: TipoDocumento;
  /** Id de la factura o de la salida. */
  documento_id: string;
  serie: string;
  numero: string;
  fecha: string;
  total: number | string;
  pagado: number | string;
}

/** Factura o salida sin factura con saldo. En una salida, serie y número forman "S-000001". */
export interface FacturaPorCobrar {
  id: string;
  tipo: TipoDocumento;
  serie: string;
  numero: string;
  fecha: string;
  total: number;
  pagado: number;
  saldo: number;
  dias: number;
  tramo: Tramo;
}

export interface CuentaCliente {
  cliente: { id: string; nombre: string; nit: string | null };
  saldo: number;
  tramos: Record<Tramo, number>;
  /** Facturas y salidas sin factura con saldo. */
  facturas: FacturaPorCobrar[];
}

export interface CuentasPorCobrar {
  corte: string;
  saldo: number;
  tramos: Record<Tramo, number>;
  clientes: CuentaCliente[];
}

const tramosVacios = (): Record<Tramo, number> => ({ '0-30': 0, '31-60': 0, '61-90': 0, 'mas-90': 0 });

/** Agrupa por cliente las facturas y salidas con saldo; la más antigua primero, el que más debe primero. */
export function armarCuentas(filas: FilaCuenta[], corte: string): CuentasPorCobrar {
  const porCliente = new Map<string, { cliente: CuentaCliente['cliente']; facturas: FacturaPorCobrar[] }>();
  for (const f of filas) {
    const total = Number(f.total);
    const pagado = Number(f.pagado);
    const saldo = saldoFactura(total, pagado);
    if (saldo <= 0) continue;
    const dias = Math.max(0, diasEntre(f.fecha, corte));
    let c = porCliente.get(f.cliente_id);
    if (!c) {
      c = { cliente: { id: f.cliente_id, nombre: f.cliente_nombre, nit: f.cliente_nit }, facturas: [] };
      porCliente.set(f.cliente_id, c);
    }
    c.facturas.push({ id: f.documento_id, tipo: f.tipo, serie: f.serie, numero: f.numero, fecha: f.fecha, total, pagado, saldo, dias, tramo: tramoDe(dias) });
  }

  const general = tramosVacios();
  const clientes: CuentaCliente[] = [...porCliente.values()].map(({ cliente, facturas }) => {
    const tramos = tramosVacios();
    for (const f of facturas) tramos[f.tramo] += centavos(f.saldo);
    for (const t of TRAMOS) {
      general[t] += tramos[t];
      tramos[t] = aQ(tramos[t]);
    }
    facturas.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.numero.localeCompare(b.numero));
    return { cliente, saldo: aQ(facturas.reduce((s, f) => s + centavos(f.saldo), 0)), tramos, facturas };
  });
  clientes.sort((a, b) => b.saldo - a.saldo || a.cliente.nombre.localeCompare(b.cliente.nombre));
  let saldo = 0;
  for (const t of TRAMOS) {
    saldo += general[t];
    general[t] = aQ(general[t]);
  }
  return { corte, saldo: aQ(saldo), tramos: general, clientes };
}

export interface MovimientoCuenta {
  fecha: string;
  tipo: TipoDocumento | 'cobro';
  /** Factura "A-12" o salida "S-000001"; en un cobro, la que paga. */
  documento: string;
  detalle: string;
  cargo: number;
  abono: number;
  /** Saldo después de este movimiento. */
  saldo: number;
}

export interface EstadoCuentaMovimientos {
  saldoAnterior: number;
  movimientos: MovimientoCuenta[];
  cargos: number;
  abonos: number;
  saldoFinal: number;
}

/**
 * Libro del cliente: parte del saldo anterior y suma facturas y salidas sin factura
 * (cargos) y resta cobros (abonos) en orden de fecha; el mismo día, primero los cargos.
 */
export function armarEstadoCuenta(
  saldoAnterior: number,
  movimientos: Omit<MovimientoCuenta, 'saldo'>[],
): EstadoCuentaMovimientos {
  const orden = [...movimientos].sort(
    (a, b) => a.fecha.localeCompare(b.fecha) || Number(a.tipo === 'cobro') - Number(b.tipo === 'cobro') || a.documento.localeCompare(b.documento),
  );
  let saldo = centavos(saldoAnterior);
  let cargos = 0;
  let abonos = 0;
  const conSaldo = orden.map((m) => {
    cargos += centavos(m.cargo);
    abonos += centavos(m.abono);
    saldo += centavos(m.cargo) - centavos(m.abono);
    return { ...m, saldo: aQ(saldo) };
  });
  return { saldoAnterior, movimientos: conSaldo, cargos: aQ(cargos), abonos: aQ(abonos), saldoFinal: aQ(saldo) };
}
