/**
 * El libro de una cuenta de banco, sin base de datos: ordena todo lo que la mueve y calcula
 * el saldo después de cada cambio. Todo en centavos enteros.
 */
export type TipoLibro = 'saldo' | 'deposito' | 'retiro' | 'pedido' | 'cobro';

export interface FilaLibro {
  id: string;
  bancoId: string;
  tipo: TipoLibro;
  /** AAAA-MM-DD */
  fecha: string;
  creadoEn: Date;
  monto: number;
  /** Pedido, factura o salida: "0112", "A-12", "S-000001". */
  documento: string | null;
  detalle: string | null;
  /** Número de boleta, cheque o transferencia; si no hay, la factura o autorización del pedido. */
  referencia: string | null;
  /** La parte del monto que es interés (pagos de abasto). */
  interes: number | null;
  usuario: string | null;
  anulado: boolean;
  motivoAnulacion: string | null;
}

export interface MovimientoLibro extends FilaLibro {
  /** Cuánto subió (+) o bajó (−) el saldo. Null si aún no se conocía el saldo. */
  cambio: number | null;
  /** Saldo después de este movimiento. Null mientras no se ha anotado el saldo de la cuenta. */
  saldo: number | null;
}

const centavos = (v: number) => Math.round(v * 100);
const aQ = (c: number) => c / 100;

/**
 * Del más antiguo al más reciente: por fecha y, en el mismo día, por el momento en que se
 * registró. Un "saldo" pone la cuenta en ese monto, así que lo anterior ya va incluido en él
 * (aunque se registre después con una fecha pasada). Los anulados se ven, pero no cuentan.
 */
export function armarLibro(filas: FilaLibro[]): MovimientoLibro[] {
  const orden = [...filas].sort(
    (a, b) =>
      a.fecha.localeCompare(b.fecha) || a.creadoEn.getTime() - b.creadoEn.getTime() || a.id.localeCompare(b.id),
  );
  let saldo: number | null = null;
  return orden.map((f) => {
    const monto = centavos(f.monto);
    let cambio: number | null = f.tipo === 'pedido' || f.tipo === 'retiro' ? -monto : monto;
    if (f.anulado) cambio = 0;
    else if (f.tipo === 'saldo') {
      cambio = saldo === null ? null : monto - saldo;
      saldo = monto;
    } else if (saldo !== null) saldo += cambio;
    return { ...f, cambio: cambio === null ? null : aQ(cambio), saldo: saldo === null ? null : aQ(saldo) };
  });
}

export const saldoFinal = (libro: MovimientoLibro[]) => libro.at(-1)?.saldo ?? null;

/** La parte del libro que cae en el periodo, con el saldo con que empezó y con que terminó. */
export function recortarLibro(libro: MovimientoLibro[], desde?: string, hasta?: string) {
  const antes = desde ? libro.filter((m) => m.fecha < desde) : [];
  const movimientos = libro.filter((m) => (!desde || m.fecha >= desde) && (!hasta || m.fecha <= hasta));
  return {
    saldoAnterior: saldoFinal(antes),
    saldoFinal: movimientos.length ? saldoFinal(movimientos) : saldoFinal(antes),
    movimientos,
  };
}
