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
