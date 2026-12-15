/** Ficha de un pedido (nota de entrada): su kárdex y sus descargas en PDF y Excel. */
import { textoFormaPago, type LineaNotaEntrada, type MovimientoInventario, type NotaEntrada } from "./api";
import { cargarLogo, EMPRESA } from "./empresa";
import { exportarExcel } from "./exportar";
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
  if (n.facturadoEn) {
    datos.push(["Factura", `${n.facturaNumero ?? ""}${n.facturaFecha ? ` · ${formatoDia(n.facturaFecha)}` : ""}`]);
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
  const [{ jsPDF }, { autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "letter", compress: true });
  const margen = 40;
  const ancho = doc.internal.pageSize.getWidth();
  const derecha = ancho - margen;

  // Encabezado: logo y empresa a la izquierda; pedido y fecha a la derecha.
  const logo = await cargarLogo();
  let x = margen;
  if (logo) {
    const alto = 56;
    const anchoLogo = Math.min((logo.ancho / logo.alto) * alto, 150);
    doc.addImage(logo.dataUrl, logo.formato.toUpperCase(), margen, margen - 4, anchoLogo, (anchoLogo * logo.alto) / logo.ancho, undefined, "FAST");
    x = margen + anchoLogo + 12;
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text(EMPRESA, x, margen + 14);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(100);
  doc.text("Nota de entrada de materia prima", x, margen + 28);
  doc.setTextColor(0);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("PEDIDO", derecha, margen + 10, { align: "right" });
  doc.setFontSize(11);
  doc.text(`N.º ${n.numeroPedido}`, derecha, margen + 26, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.text(textoEstadoNota(n), derecha, margen + 40, { align: "right" });

  // Datos del pedido en dos columnas dentro de un recuadro.
  let y = margen + 76;
  const datos = datosPedido(n);
  const mitad = Math.ceil(datos.length / 2);
  const columnas = [datos.slice(0, mitad), datos.slice(mitad)];
  const anchoColumna = (ancho - margen * 2) / 2;
  const alturas = columnas.map((col) =>
    col.reduce((h, [, v]) => h + 13 * doc.splitTextToSize(v, anchoColumna - 110).length + 3, 0),
  );
  const altoCaja = Math.max(...alturas) + 12;
  doc.setDrawColor(200);
  doc.roundedRect(margen, y, ancho - margen * 2, altoCaja, 4, 4);
  doc.setFontSize(9);
  columnas.forEach((col, c) => {
    let yy = y + 16;
    const xx = margen + 10 + c * anchoColumna;
    for (const [k, v] of col) {
      doc.setFont("helvetica", "bold");
      doc.text(`${k}:`, xx, yy);
      doc.setFont("helvetica", "normal");
      const lineas = doc.splitTextToSize(v, anchoColumna - 110);
      doc.text(lineas, xx + 98, yy);
      yy += 13 * lineas.length + 3;
    }
  });
  y += altoCaja + 18;

  const [antes, despues] = titulosExistencia(n);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("Kárdex del pedido", margen, y);
  y += 8;
  autoTable(doc, {
    startY: y,
    margin: { left: margen, right: margen },
    head: [["Materia prima", "Cantidad", "Precio", "Subtotal", antes, despues]],
    body: filas.map((f) => [
      `${f.linea.producto.nombre}  (${f.linea.producto.codigo})`,
      `+${formatoCantidad(f.linea.cantidad)}`,
      formatoPrecio(f.linea.precioUnitario),
      formatoQuetzales(f.linea.subtotal),
      numero(f.antes),
      numero(f.despues),
    ]),
    foot: [["TOTAL", `+${formatoCantidad(n.lineas.reduce((s, l) => s + l.cantidad, 0))}`, "", formatoQuetzales(n.total), "", ""]],
    theme: "grid",
    styles: { font: "helvetica", fontSize: 9, cellPadding: 5, lineColor: [214, 211, 209], lineWidth: 0.5 },
    headStyles: { fillColor: [41, 37, 36], textColor: 255, fontStyle: "bold" },
    footStyles: { fillColor: [245, 245, 244], textColor: 20, fontStyle: "bold" },
    columnStyles: { 1: { halign: "right" }, 2: { halign: "right" }, 3: { halign: "right" }, 4: { halign: "right" }, 5: { halign: "right", fontStyle: "bold" } },
    didParseCell: (d) => {
      if ((d.section === "head" || d.section === "foot") && d.column.index > 0) d.cell.styles.halign = "right";
    },
  });

  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(120);
  doc.text(
    `Generado el ${new Intl.DateTimeFormat("es-GT", { dateStyle: "long", timeStyle: "short" }).format(new Date())}`,
    margen,
    doc.internal.pageSize.getHeight() - 24,
  );
  doc.save(`pedido-${n.numeroPedido}.pdf`);
}
