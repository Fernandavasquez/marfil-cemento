/** Ficha de una salida de bodega: su kárdex y sus descargas en PDF y Excel. */
import type { LineaSalida, MovimientoInventario, Salida } from "./api";
import { exportarExcel } from "./exportar";
import { descargarFichaPdf } from "./ficha-pdf";
import { formatoCantidad, formatoDia, formatoFactura, formatoFecha, formatoNit, formatoSalida } from "./formato";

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
  if (s.estado === "anulada") {
    datos.push(["Anulada", [s.anuladaEn && formatoFecha(s.anuladaEn), s.anuladaPor?.nombre].filter(Boolean).join(" · ")]);
    datos.push(["Motivo", s.motivoAnulacion ?? ""]);
  } else if (s.factura !== undefined) datos.push(["Factura", s.factura ? formatoFactura(s.factura) : "Sin factura"]);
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
    head: ["Materia prima", "Cantidad", "Existencia antes", "Quedó en"],
    body: filas.map((f) => [
      `${f.linea.producto.nombre}  (${f.linea.producto.codigo})`,
      `−${formatoCantidad(f.linea.cantidad)}`,
      numero(f.antes),
      numero(f.despues),
    ]),
    foot: ["TOTAL", `−${formatoCantidad(unidades(s))}`, "", ""],
    archivo: `salida-${formatoSalida(s.numero)}`,
  });
}
