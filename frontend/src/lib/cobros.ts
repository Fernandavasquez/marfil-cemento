import type { Cobro, FormaCobro, Tramo } from "./api";
import { formatoFactura, formatoSalida } from "./formato";

/** Lo que paga el cobro: "A-12", o "S-000001" si fue una salida sin factura. */
export const documentoCobro = (c: Cobro) => (c.salida ? formatoSalida(c.salida.numero) : c.factura ? formatoFactura(c.factura) : "");
/** "factura A-12" o "salida S-000001", para armar frases. */
export const textoDocumentoCobro = (c: Cobro) => `${c.salida ? "salida" : "factura"} ${documentoCobro(c)}`;
export const clienteCobro = (c: Cobro) => (c.salida ?? c.factura)?.cliente.nombre ?? "";

export const FORMAS_COBRO: { valor: FormaCobro; texto: string }[] = [
  { valor: "efectivo", texto: "Efectivo" },
  { valor: "deposito", texto: "Depósito" },
  { valor: "transferencia", texto: "Transferencia" },
  { valor: "cheque", texto: "Cheque" },
];

export const textoForma = (f: FormaCobro) => FORMAS_COBRO.find((x) => x.valor === f)?.texto ?? f;

/** Depósito y transferencia piden el banco donde entró el dinero. */
export const pideBanco = (f: FormaCobro) => f === "deposito" || f === "transferencia";

export const TRAMOS: { valor: Tramo; texto: string }[] = [
  { valor: "0-30", texto: "0 a 30 días" },
  { valor: "31-60", texto: "31 a 60 días" },
  { valor: "61-90", texto: "61 a 90 días" },
  { valor: "mas-90", texto: "Más de 90 días" },
];

/** Color del tramo: verde al día, ámbar, naranja, rojo. */
export const COLOR_TRAMO: Record<Tramo, string> = {
  "0-30": "bg-green-100 text-green-800",
  "31-60": "bg-amber-100 text-amber-900",
  "61-90": "bg-orange-100 text-orange-900",
  "mas-90": "bg-red-100 text-red-800",
};
