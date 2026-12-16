/** Cifras para las gráficas del inicio: ventas por mes, materia prima y clientes que más venden. */
export interface VentaMes {
  /** AAAA-MM */
  mes: string;
  /** Facturas vigentes del mes, en Q. */
  facturado: number;
  /** Cobros vigentes del mes, en Q. */
  cobrado: number;
  facturas: number;
}

export interface TopVenta {
  id: string;
  nombre: string;
  /** Lo facturado en el periodo, en Q. */
  monto: number;
  /** Unidades (materia prima) o facturas (clientes). */
  cantidad: number;
}

export interface Estadisticas {
  desde: string;
  hasta: string;
  meses: VentaMes[];
  materiaPrima: TopVenta[];
  clientes: TopVenta[];
}

/** Los últimos `n` meses AAAA-MM hasta `hasta` (incluido), del más viejo al más nuevo. */
export function ultimosMeses(hasta: string, n: number): string[] {
  const [a, m] = hasta.split('-').map(Number) as [number, number];
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(a, m - n + i, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  });
}

/** Rellena con cero los meses sin ventas, para que la gráfica no salte meses. */
export function completarMeses(meses: string[], filas: { mes: string; facturado: number | string; cobrado: number | string; facturas: number | string }[]): VentaMes[] {
  const por = new Map(filas.map((f) => [f.mes, f]));
  return meses.map((mes) => {
    const f = por.get(mes);
    return { mes, facturado: Number(f?.facturado ?? 0), cobrado: Number(f?.cobrado ?? 0), facturas: Number(f?.facturas ?? 0) };
  });
}
