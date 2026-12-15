/** Cálculo puro del control mensual (sin base de datos), para poder probarlo. */

export interface MovimientosProducto {
  /** Existencia al empezar el mes (incluye los ajustes con fecha del día 1). */
  inicial: number;
  compras: number;
  /** Salidas de bodega del mes, en positivo. */
  ventas: number;
  /** Ajustes del mes después del día 1 (conteos físicos). */
  ajustes: number;
}

export interface FilaControl extends MovimientosProducto {
  total: number;
  final: number;
  facturado: number;
  porSacar: number;
  restanteAnterior: number;
  pendiente: number;
}

/** Último día del mes, AAAA-MM-DD. */
export function finDeMes(mes: string): string {
  const [a, m] = mes.split('-').map(Number);
  const dias = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return `${mes}-${String(dias).padStart(2, '0')}`;
}

/**
 * Restante del mes anterior: lo pendiente inicial (si se fijó para este mes o uno
 * anterior) más lo vendido menos lo facturado en cada mes desde entonces hasta el
 * mes anterior al consultado. Sin pendiente inicial, cuenta toda la historia.
 */
export function restanteAnterior(
  mes: string,
  porMes: { mes: string; ventas: number; facturado: number }[],
  inicial?: { mes: string; cantidad: number },
): number {
  const usarInicial = inicial && inicial.mes <= mes;
  const desde = usarInicial ? inicial.mes : '';
  return porMes
    .filter((x) => x.mes >= desde && x.mes < mes)
    .reduce((s, x) => s + x.ventas - x.facturado, usarInicial ? inicial.cantidad : 0);
}

/** Las filas de la tabla, con las mismas fórmulas de la hoja de control. */
export function calcularFila(m: MovimientosProducto, facturado: number, restante: number): FilaControl {
  const total = m.inicial + m.compras;
  return {
    ...m,
    total,
    final: total - m.ventas + m.ajustes,
    facturado,
    // Lo facturado que los clientes aún no sacan de bodega.
    porSacar: facturado - m.ventas,
    restanteAnterior: restante,
    // Restante anterior − por sacar (6,550 − 5,979 = 571).
    pendiente: restante - (facturado - m.ventas),
  };
}
