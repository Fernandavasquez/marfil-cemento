const quetzales = new Intl.NumberFormat("es-GT", {
  style: "currency",
  currency: "GTQ",
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
});

const quetzalesExactos = new Intl.NumberFormat("es-GT", {
  style: "currency",
  currency: "GTQ",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Q 74.48 — admite hasta 4 decimales (precios unitarios). */
export const formatoPrecio = (valor: number) => quetzales.format(valor);

/** Q 46,922.40 — siempre 2 decimales (totales). */
export const formatoQuetzales = (valor: number) => quetzalesExactos.format(valor);

const fechaHora = new Intl.DateTimeFormat("es-GT", {
  dateStyle: "short",
  timeStyle: "short",
});

export const formatoFecha = (iso: string) => fechaHora.format(new Date(iso));

const dia = new Intl.DateTimeFormat("es-GT", { dateStyle: "medium", timeZone: "UTC" });

/** "2026-12-01" → "1 dic 2026". Para fechas sin hora (no cambia de día por la zona horaria). */
export const formatoDia = (fecha: string) => dia.format(new Date(`${fecha}T00:00:00Z`));

/** Hoy en la computadora del usuario, AAAA-MM-DD (para campos de fecha). */
export const hoyLocal = () => new Date().toLocaleDateString("en-CA");

/** NIT con guion antes del verificador (1234567-K). C/F y el CUI de 13 dígitos quedan igual. */
export function formatoNit(nit: string): string {
  if (nit === "C/F" || /^\d{13}$/.test(nit) || nit.length < 2) return nit;
  return `${nit.slice(0, -1)}-${nit.slice(-1)}`;
}

/**
 * Misma regla que el backend: C/F, o de 1 a 13 dígitos con una K opcional al final.
 * No revisa el dígito verificador. Acepta guiones, espacios y minúsculas.
 */
export function nitValido(valor: string): boolean {
  const nit = valor.toUpperCase().replace(/[\s.-]/g, "");
  return nit === "CF" || nit === "C/F" || /^\d{1,13}K?$/.test(nit);
}

/** Número de salida con ceros: 12 → S-000012. */
export const formatoSalida = (numero: number) => `S-${String(numero).padStart(6, "0")}`;

/** Cantidad entera con separador de miles. */
export const formatoCantidad = (n: number) => n.toLocaleString("es-GT");

/** "A1-123", o solo "123" si la factura no tiene serie. */
export const formatoFactura = (f: { serie: string; numero: string }) => (f.serie ? `${f.serie}-${f.numero}` : f.numero);
