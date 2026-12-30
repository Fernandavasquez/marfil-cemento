/** Abasto: crédito de Cementos Progreso. Vence a los días de gracia de la fecha de la factura. */
import type { NotaEntrada } from "./api";
import { formatoCantidad } from "./formato";

const DIA = 86_400_000;
const aMs = (fecha: string) => Date.parse(`${fecha}T00:00:00Z`);

export function sumarDias(fecha: string, dias: number): string {
  return new Date(aMs(fecha) + dias * DIA).toISOString().slice(0, 10);
}

/** AAAA-MM-DD, o null si todavía no tiene factura. */
export const vencimientoAbasto = (n: Pick<NotaEntrada, "facturaFecha" | "diasGracia">) =>
  n.facturaFecha ? sumarDias(n.facturaFecha, n.diasGracia) : null;

/** Días que faltan para el vencimiento; negativo si ya pasó. Null sin factura. */
export function diasRestantes(n: Pick<NotaEntrada, "facturaFecha" | "diasGracia">, hoy: string): number | null {
  const vence = vencimientoAbasto(n);
  return vence ? Math.round((aMs(vence) - aMs(hoy)) / DIA) : null;
}

/** Interés anual que se cobra por cada día después del vencimiento. */
export const INTERES_ANUAL = 9;

/** Días de atraso si se paga en esa fecha; 0 si aún no vence. */
export const diasAtraso = (n: Pick<NotaEntrada, "facturaFecha" | "diasGracia">, fecha: string) => (fecha ? Math.max(0, -(diasRestantes(n, fecha) ?? 0)) : 0);

/** monto × 9% ÷ 365 × días de atraso, al centavo. */
export const interesAbasto = (monto: number, atraso: number) => Math.round((Math.round(monto * 100) * INTERES_ANUAL * atraso) / 36_500) / 100;

/** Con esto o menos se avisa que está por vencer. */
export const DIAS_AVISO = 3;

export const textoRestantes = (dias: number) =>
  dias < 0 ? `Venció hace ${-dias} día${dias === -1 ? "" : "s"}` : dias === 0 ? "Vence hoy" : `${dias} día${dias === 1 ? "" : "s"}`;

/** La cal da 45 días de gracia; lo demás, 15. Es solo la propuesta: se puede cambiar. */
export const diasGraciaPropuestos = (n: NotaEntrada) =>
  n.lineas.length > 0 && n.lineas.every((l) => /\bcal\b/i.test(`${l.producto.nombre} ${l.producto.categoria?.nombre ?? ""}`)) ? 45 : 15;

export const textoProductos = (n: NotaEntrada) => n.lineas.map((l) => `${formatoCantidad(l.cantidad)} ${l.producto.nombre}`).join("\n");

/** Primero lo que vence antes; al final lo que aún no tiene factura. */
export const porVencimiento = (a: NotaEntrada, b: NotaEntrada) =>
  (vencimientoAbasto(a) ?? "9999").localeCompare(vencimientoAbasto(b) ?? "9999") || a.creadoEn.localeCompare(b.creadoEn);
