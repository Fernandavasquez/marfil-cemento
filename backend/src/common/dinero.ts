/**
 * cantidad × precio, redondeado a centavos. Se calcula con enteros (el precio
 * tiene hasta 4 decimales) para evitar errores de coma flotante: 7 × 1.005 = 7.04.
 */
export function calcularSubtotal(cantidad: number, precioUnitario: number): number {
  const precioDiezmilesimos = Math.round(precioUnitario * 10_000);
  const totalDiezmilesimos = cantidad * precioDiezmilesimos;
  return Math.round(totalDiezmilesimos / 100) / 100;
}

/** Suma subtotales en centavos enteros para no acumular errores de coma flotante. */
export function calcularTotal(subtotales: number[]): number {
  return subtotales.reduce((centavos, s) => centavos + Math.round(s * 100), 0) / 100;
}

/** Q1,234.50 */
export const quetzales = (monto: number) =>
  `Q${monto.toLocaleString('es-GT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
