/** Ficha de un pedido (nota de entrada): su kárdex y sus descargas en PDF y Excel. */
import { textoFormaPago, type LineaNotaEntrada, type MovimientoInventario, type NotaEntrada } from "./api";
import { vencimientoAbasto } from "./abasto";
import { exportarExcel } from "./exportar";
import { descargarFichaPdf } from "./ficha-pdf";
import { formatoCantidad, formatoDia, formatoFecha, formatoPrecio, formatoQuetzales } from "./formato";
import { textoEstadoNota } from "./reportes";

export interface FilaKardex {
  linea: LineaNotaEntrada;
  /** Existencia antes de entrar (liberado) o la de hoy (pendiente). null si no se sabe. */
  antes: number | null;
  /** En cuánto quedó (liberado) o quedará al liberarlo (pendiente). */
  despues: number | null;
}

/**
 * Liberado: lo que anotó el kárdex al liberarlo. Pendiente: existencia de hoy y cómo
 * quedará. Si una materia prima aparece en dos líneas, cada línea toma su propio movimiento.
 */
export function filasKardex(nota: NotaEntrada, movimientos: MovimientoInventario[] | null): FilaKardex[] {
  if (nota.estado !== "liberado") {
    const acumulado = new Map<string, number>();
    return nota.lineas.map((linea) => {
      const antes = acumulado.get(linea.producto.id) ?? linea.producto.stock;
      const despues = antes + linea.cantidad;
      acumulado.set(linea.producto.id, despues);
      return { linea, antes, despues };
    });
  }
  // Los movimientos llegan del más reciente al más antiguo: se toman en orden de registro.
  const libres = [...(movimientos ?? [])].reverse();
  return nota.lineas.map((linea) => {
    const i = libres.findIndex((m) => m.producto.id === linea.producto.id && m.cantidad === linea.cantidad);
    const j = i >= 0 ? i : libres.findIndex((m) => m.producto.id === linea.producto.id);
    if (j < 0) return { linea, antes: null, despues: null };
    const [m] = libres.splice(j, 1);
    return { linea, antes: m!.stockResultante - m!.cantidad, despues: m!.stockResultante };
  });
}

/** Datos del pedido, en el orden en que se muestran en la ficha, el PDF y el Excel. */
export function datosPedido(n: NotaEntrada): [string, string][] {
  const datos: [string, string][] = [
    ["Proveedor", n.proveedor],
    ["Fecha del pedido", formatoDia(n.fechaPedido)],
    ["Lugar de entrega", n.lugarEntrega],
    ["Forma de pago", textoFormaPago(n.formaPago)],
    ["Banco", n.cuenta ? `${n.banco} · ${n.cuenta}` : n.banco],
    ["Autorización", n.autorizacion],
    ["Estado", textoEstadoNota(n)],
    ["Registrado", `${formatoFecha(n.creadoEn)}${n.registradoPor ? ` · ${n.registradoPor.nombre}` : ""}`],
  ];
  if (n.liberadoEn) datos.push(["Liberado", `${formatoFecha(n.liberadoEn)}${n.liberadoPor ? ` · ${n.liberadoPor.nombre}` : ""}`]);
  if (n.piloto) datos.push(["Piloto", n.piloto]);
  if (n.placa) datos.push(["Placa", n.placa]);
  if (n.destino) datos.push(["Destino", n.destino]);
  if (n.facturadoEn) {
    datos.push(["Factura", `${n.facturaNumero ?? ""}${n.facturaFecha ? ` · ${formatoDia(n.facturaFecha)}` : ""}`]);
    if (n.facturaSap) datos.push(["SAP", n.facturaSap]);
    const vence = vencimientoAbasto(n);
    if (n.formaPago === "abasto" && vence) {
      datos.push(["Vencimiento", `${formatoDia(vence)} · ${n.diasGracia} días de gracia`]);
      datos.push(["Pago", n.pagoFecha ? `${formatoDia(n.pagoFecha)} · ${n.pagoBanco?.nombre ?? ""}${n.pagoInteres ? ` · Interés ${formatoQuetzales(n.pagoInteres)}` : ""}` : "Pendiente"]);
    }
    if (n.facturaObservaciones) datos.push(["Observaciones de la factura", n.facturaObservaciones]);
  }
  return datos;
}

export const titulosExistencia = (n: NotaEntrada) =>
  n.estado === "liberado" ? (["Existencia antes", "Quedó en"] as const) : (["Existencia hoy", "Quedará en"] as const);

const numero = (v: number | null) => (v === null ? "—" : formatoCantidad(v));

export async function descargarPedidoExcel(n: NotaEntrada, filas: FilaKardex[]) {
  const [antes, despues] = titulosExistencia(n);
  await exportarExcel<FilaKardex, FilaKardex>({
    titulo: `Pedido ${n.numeroPedido}`,
    archivo: `pedido-${n.numeroPedido}`,
    datos: datosPedido(n),
    excel: {
      filas,
      columnas: [
        { titulo: "Código", valor: (f) => f.linea.producto.codigo, ancho: 10 },
        { titulo: "Materia prima", valor: (f) => f.linea.producto.nombre, ancho: 30 },
        { titulo: "Cantidad", valor: (f) => f.linea.cantidad, tipo: "numero", ancho: 12, total: true },
        { titulo: "Precio", valor: (f) => f.linea.precioUnitario, tipo: "precio", ancho: 12 },
        { titulo: "Subtotal", valor: (f) => f.linea.subtotal, tipo: "dinero", ancho: 16, total: true },
        { titulo: antes, valor: (f) => f.antes, tipo: "numero", ancho: 16 },
        { titulo: despues, valor: (f) => f.despues, tipo: "numero", ancho: 14 },
      ],
    },
  });
}

export async function descargarPedidoPdf(n: NotaEntrada, filas: FilaKardex[]) {
  const [antes, despues] = titulosExistencia(n);
  await descargarFichaPdf({
    tipo: "PEDIDO",
    numero: n.numeroPedido,
    subtitulo: "Nota de entrada de materia prima",
    estado: textoEstadoNota(n),
    datos: datosPedido(n),
    tituloTabla: "Kárdex del pedido",
    head: ["Materia prima", "Cantidad", "Precio", "Subtotal", antes, despues],
    body: filas.map((f) => [
      `${f.linea.producto.nombre}  (${f.linea.producto.codigo})`,
      `+${formatoCantidad(f.linea.cantidad)}`,
      formatoPrecio(f.linea.precioUnitario),
      formatoQuetzales(f.linea.subtotal),
      numero(f.antes),
      numero(f.despues),
    ]),
    foot: ["TOTAL", `+${formatoCantidad(n.lineas.reduce((s, l) => s + l.cantidad, 0))}`, "", formatoQuetzales(n.total), "", ""],
    archivo: `pedido-${n.numeroPedido}`,
  });
}
