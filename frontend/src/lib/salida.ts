/** Ficha de una salida de bodega: su kárdex y sus descargas en PDF y Excel. */
import type { LineaSalida, MovimientoInventario, Salida } from "./api";
import { FORMAS_COBRO } from "./cobros";
import { exportarExcel } from "./exportar";
import { descargarFichaPdf } from "./ficha-pdf";
import { formatoCantidad, formatoDia, formatoFactura, formatoFecha, formatoNit, formatoPrecio, formatoQuetzales, formatoSalida } from "./formato";

export interface FilaKardexSalida {
  linea: LineaSalida;
  /** Existencia antes de sacar. null si no se encontró el movimiento. */
  antes: number | null;
  /** En cuánto quedó la existencia. */
  despues: number | null;
}

/** Lo que anotó el kárdex al registrar la salida, línea por línea (sin la devolución, si se anuló). */
export function filasKardexSalida(s: Salida, movimientos: MovimientoInventario[] | null): FilaKardexSalida[] {
  // Los movimientos llegan del más reciente al más antiguo: se toman en orden de registro.
  const libres = (movimientos ?? []).filter((m) => m.cantidad < 0).reverse();
  return s.lineas.map((linea) => {
    const i = libres.findIndex((m) => m.producto.id === linea.producto.id && m.cantidad === -linea.cantidad);
    const j = i >= 0 ? i : libres.findIndex((m) => m.producto.id === linea.producto.id);
    if (j < 0) return { linea, antes: null, despues: null };
    const [m] = libres.splice(j, 1);
    return { linea, antes: m!.stockResultante - m!.cantidad, despues: m!.stockResultante };
  });
}

/** Unidades de una línea que faltan facturar. */
export const pendienteLinea = (l: LineaSalida) => Math.max(l.cantidad - l.facturado, 0);

/** Lo facturado y lo que falta de toda la salida, en unidades. */
export function avanceFactura(s: Salida) {
  const facturado = s.lineas.reduce((t, l) => t + l.facturado, 0);
  const falta = s.lineas.reduce((t, l) => t + pendienteLinea(l), 0);
  return { facturado, falta, total: unidades(s), parcial: s.facturas.length > 0 && falta > 0 };
}

/** Facturas que la cobran, cuánto falta, o si el cliente no quiso factura. */
export function textoFacturaSalida(s: Salida): string {
  if (!s.conFactura) return "No quiere factura";
  if (!s.facturas.length) return "Por facturar";
  const a = avanceFactura(s);
  const numeros = s.facturas.map(formatoFactura).join(", ");
  return a.parcial ? `${numeros} · facturado ${formatoCantidad(a.facturado)} de ${formatoCantidad(a.total)}, faltan ${formatoCantidad(a.falta)}` : numeros;
}

export const textoPagoSalida = (s: Salida) => (s.formaPago === "credito" ? "Crédito" : (FORMAS_COBRO.find((f) => f.valor === s.formaPago)?.texto ?? ""));

/**
 * Cuánto se ha pagado. El saldo solo se dice de las ventas sin factura: en las demás se lleva en
 * la factura, que pudo recibir otros pagos.
 */
export function textoPagado(s: Salida): string {
  if (s.estado === "anulada") return "";
  const debe = Math.round((s.total - s.pagado) * 100) / 100;
  if (s.pagado > 0 && debe <= 0) return "Pagado completo";
  if (s.pagado > 0) return s.conFactura ? `Pagó ${formatoQuetzales(s.pagado)} al salir` : `Pagó ${formatoQuetzales(s.pagado)}, debe ${formatoQuetzales(debe)}`;
  return !s.conFactura && debe > 0 ? `Debe ${formatoQuetzales(debe)}` : "";
}

/** Se le da comprobante de venta a la salida vigente que no lleva factura. */
export const llevaComprobante = (s: Salida) => s.estado === "vigente" && !s.conFactura;

/** Datos de la salida, en el orden en que se muestran en la ficha, el PDF y el Excel. */
export function datosSalida(s: Salida): [string, string][] {
  const datos: [string, string][] = [
    ["Fecha", formatoDia(s.fecha)],
    ["Cliente", s.cliente.nombre],
    ["NIT", formatoNit(s.cliente.nit)],
  ];
  if (s.cliente.direccion) datos.push(["Dirección", s.cliente.direccion]);
  if (s.cliente.telefono) datos.push(["Teléfono", s.cliente.telefono]);
  datos.push(["Registrado", `${formatoFecha(s.creadoEn)} · ${s.registradoPor.nombre}`]);
  if (s.formaPago) datos.push(["Forma de pago", textoPagoSalida(s)]);
  if (textoPagado(s)) datos.push(["Pago", textoPagado(s)]);
  if (s.estado === "anulada") {
    datos.push(["Anulada", [s.anuladaEn && formatoFecha(s.anuladaEn), s.anuladaPor?.nombre].filter(Boolean).join(" · ")]);
    datos.push(["Motivo", s.motivoAnulacion ?? ""]);
  } else {
    datos.push(["Factura", textoFacturaSalida(s)]);
    // Con varias materias primas, el total no dice de cuál falta.
    if (avanceFactura(s).parcial && s.lineas.length > 1) {
      datos.push(["Falta facturar", s.lineas.filter((l) => pendienteLinea(l) > 0).map((l) => `${formatoCantidad(pendienteLinea(l))} de ${l.producto.nombre}`).join(", ")]);
    }
  }
  if (s.precioEstimado) datos.push(["Precios", "Se registró sin precio: se usa el precio de venta actual"]);
  if (s.observaciones) datos.push(["Observaciones", s.observaciones]);
  return datos;
}

const numero = (v: number | null) => (v === null ? "—" : formatoCantidad(v));
const unidades = (s: Salida) => s.lineas.reduce((t, l) => t + l.cantidad, 0);

export async function descargarSalidaExcel(s: Salida, filas: FilaKardexSalida[]) {
  await exportarExcel<FilaKardexSalida, FilaKardexSalida>({
    titulo: `Salida ${formatoSalida(s.numero)}`,
    archivo: `salida-${formatoSalida(s.numero)}`,
    datos: datosSalida(s),
    excel: {
      filas,
      columnas: [
        { titulo: "Código", valor: (f) => f.linea.producto.codigo, ancho: 10 },
        { titulo: "Materia prima", valor: (f) => f.linea.producto.nombre, ancho: 30 },
        { titulo: "Cantidad", valor: (f) => f.linea.cantidad, tipo: "numero", ancho: 12, total: true },
        { titulo: "Precio", valor: (f) => f.linea.precioUnitario, tipo: "precio", ancho: 12 },
        { titulo: "Subtotal", valor: (f) => f.linea.subtotal, tipo: "dinero", ancho: 16, total: true },
        { titulo: "Existencia antes", valor: (f) => f.antes, tipo: "numero", ancho: 16 },
        { titulo: "Quedó en", valor: (f) => f.despues, tipo: "numero", ancho: 14 },
      ],
    },
  });
}

export async function descargarSalidaPdf(s: Salida, filas: FilaKardexSalida[]) {
  await descargarFichaPdf({
    tipo: "SALIDA",
    numero: formatoSalida(s.numero),
    subtitulo: "Salida de bodega",
    estado: s.estado === "anulada" ? `ANULADA · ${formatoDia(s.fecha)}` : formatoDia(s.fecha),
    datos: datosSalida(s),
    tituloTabla: "Kárdex de la salida",
    head: ["Materia prima", "Cantidad", "Precio", "Subtotal", "Existencia antes", "Quedó en"],
    body: filas.map((f) => [
      `${f.linea.producto.nombre}  (${f.linea.producto.codigo})`,
      `−${formatoCantidad(f.linea.cantidad)}`,
      formatoPrecio(f.linea.precioUnitario),
      formatoQuetzales(f.linea.subtotal),
      numero(f.antes),
      numero(f.despues),
    ]),
    foot: ["TOTAL", `−${formatoCantidad(unidades(s))}`, "", formatoQuetzales(s.total), "", ""],
    archivo: `salida-${formatoSalida(s.numero)}`,
  });
}

/** Comprobante para el cliente que no quiso factura: qué se llevó, a qué precio y el total. */
export async function descargarComprobantePdf(s: Salida) {
  const datos: [string, string][] = [
    ["Fecha", formatoDia(s.fecha)],
    ["Cliente", s.cliente.nombre],
  ];
  if (s.cliente.direccion) datos.push(["Dirección", s.cliente.direccion]);
  if (s.cliente.telefono) datos.push(["Teléfono", s.cliente.telefono]);
  if (s.formaPago) datos.push(["Forma de pago", textoPagoSalida(s)]);
  if (textoPagado(s)) datos.push(["Pago", textoPagado(s)]);
  datos.push(["Atendió", s.registradoPor.nombre]);
  if (s.observaciones) datos.push(["Observaciones", s.observaciones]);
  await descargarFichaPdf({
    tipo: "COMPROBANTE DE VENTA",
    numero: formatoSalida(s.numero),
    subtitulo: "Cemento y materiales de construcción",
    estado: formatoDia(s.fecha),
    datos,
    tituloTabla: "Detalle de la venta",
    head: ["Producto", "Cantidad", "Precio", "Subtotal"],
    body: s.lineas.map((l) => [l.producto.nombre, formatoCantidad(l.cantidad), formatoPrecio(l.precioUnitario), formatoQuetzales(l.subtotal)]),
    foot: ["TOTAL", formatoCantidad(unidades(s)), "", formatoQuetzales(s.total)],
    nota: "Este comprobante no es una factura ni tiene validez fiscal.",
    archivo: `comprobante-${formatoSalida(s.numero)}`,
  });
}
