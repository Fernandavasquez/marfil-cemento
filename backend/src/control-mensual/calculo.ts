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
  /** Lo que salió a clientes que no quieren factura: no queda pendiente de facturar. */
  sinFactura: number;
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
 * anterior) más lo vendido (sin lo que no lleva factura) menos lo facturado en cada mes desde entonces hasta el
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

/** "2026-12" → "2027-01". */
export function mesSiguiente(mes: string): string {
  const [a, m] = mes.split('-').map(Number) as [number, number];
  return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, '0')}`;
}

/** Las filas de la tabla, con las mismas fórmulas de la hoja de control. */
export function calcularFila(m: MovimientosProducto, facturado: number, restante: number, sinFactura = 0): FilaControl {
  const total = m.inicial + m.compras;
  const porSacar = facturado - (m.ventas - sinFactura);
  return {
    ...m,
    total,
    final: total - m.ventas + m.ajustes,
    facturado,
    sinFactura,
    // Lo facturado que los clientes aún no sacan de bodega.
    porSacar,
    restanteAnterior: restante,
    // Restante anterior − por sacar (6,550 − 5,979 = 571).
    pendiente: restante - porSacar,
  };
}

/** De dónde salió el costo por unidad de una materia prima. */
export type FuenteCosto = 'compras-mes' | 'compras-anteriores' | 'precio-compra' | 'sin-costo';

/** Compras de una materia prima en un mes: cantidad y lo que costaron en Q. */
export interface CompraMes {
  mes: string;
  cantidad: number;
  importe: number;
}

const a4 = (v: number) => Math.round(v * 10_000) / 10_000;

/**
 * Costo por unidad para valorizar el mes. REGLA PROVISIONAL (se cambia aquí):
 * 1. Promedio ponderado de las compras liberadas en el mes (Q pagados ÷ unidades).
 * 2. Si no hubo compras ese mes, el promedio de todas las compras anteriores.
 * 3. Si nunca se ha comprado, el precio de compra de la ficha de la materia prima.
 * 4. Si tampoco tiene precio de compra, no tiene costo.
 */
export function costoPromedio(
  mes: string,
  compras: CompraMes[],
  precioCompra: number,
): { costo: number | null; fuente: FuenteCosto } {
  const promedio = (lista: CompraMes[]) => {
    const unidades = lista.reduce((s, c) => s + c.cantidad, 0);
    return unidades > 0 ? a4(lista.reduce((s, c) => s + c.importe, 0) / unidades) : null;
  };
  const delMes = promedio(compras.filter((c) => c.mes === mes));
  if (delMes !== null) return { costo: delMes, fuente: 'compras-mes' };
  const anteriores = promedio(compras.filter((c) => c.mes < mes));
  if (anteriores !== null) return { costo: anteriores, fuente: 'compras-anteriores' };
  if (precioCompra > 0) return { costo: precioCompra, fuente: 'precio-compra' };
  return { costo: null, fuente: 'sin-costo' };
}

/** Cantidad × costo, redondeado a centavos (como cada fila de la hoja de valorización). */
export function valorizar(cantidad: number, costo: number | null): number {
  return costo === null ? 0 : Math.round(cantidad * costo * 100) / 100;
}
