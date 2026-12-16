/** Estado de cuenta de un cliente: PDF y Excel. */
import type { EstadoCuenta, MovimientoCuenta } from "./api";
import { TRAMOS } from "./cobros";
import { cargarLogo, EMPRESA } from "./empresa";
import { exportarExcel } from "./exportar";
import { formatoCantidad, formatoDia, formatoFactura, formatoNit, formatoQuetzales } from "./formato";

export const periodoTexto = (e: EstadoCuenta) => `Del ${formatoDia(e.desde)} al ${formatoDia(e.hasta)}`;
const nombreArchivo = (e: EstadoCuenta) =>
  `estado-cuenta-${e.cliente.nombre.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;
/** El PDF lleva la fecha de corte; al Excel se la agrega exportarExcel. */
const archivo = (e: EstadoCuenta) => `${nombreArchivo(e)}-${e.hasta}`;

/** Materia prima despachada que falta facturar (o se facturó de más). */
export const despachoPendiente = (e: EstadoCuenta) => e.despacho?.productos.filter((p) => p.porFacturar !== 0) ?? [];

export async function descargarEstadoCuentaExcel(e: EstadoCuenta) {
  const filas: MovimientoCuenta[] = [
    { fecha: e.desde, tipo: "factura", documento: "", detalle: "Saldo anterior", cargo: 0, abono: 0, saldo: e.saldoAnterior },
    ...e.movimientos,
  ];
  await exportarExcel<MovimientoCuenta, MovimientoCuenta>({
    titulo: "Estado de cuenta",
    archivo: nombreArchivo(e),
    datos: [
      ["Cliente", e.cliente.nombre],
      ["NIT", formatoNit(e.cliente.nit)],
      ["Periodo", periodoTexto(e)],
      ["Saldo anterior", formatoQuetzales(e.saldoAnterior)],
      ["Facturado en el periodo", formatoQuetzales(e.cargos)],
      ["Pagado en el periodo", formatoQuetzales(e.abonos)],
      ["Saldo al " + formatoDia(e.hasta), formatoQuetzales(e.saldoFinal)],
    ],
    excel: {
      filas,
      columnas: [
        { titulo: "Fecha", valor: (m) => formatoDia(m.fecha), ancho: 12 },
        { titulo: "Factura", valor: (m) => m.documento, ancho: 14 },
        { titulo: "Detalle", valor: (m) => m.detalle, ancho: 40 },
        { titulo: "Cargo", valor: (m) => m.cargo || null, tipo: "dinero", ancho: 16, total: true },
        { titulo: "Abono", valor: (m) => m.abono || null, tipo: "dinero", ancho: 16, total: true },
        { titulo: "Saldo", valor: (m) => m.saldo, tipo: "dinero", ancho: 16 },
      ],
    },
  });
}

export async function descargarEstadoCuentaPdf(e: EstadoCuenta) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "letter", compress: true });
  const margen = 40;
  const ancho = doc.internal.pageSize.getWidth();
  const derecha = ancho - margen;
  const finTabla = () => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;

  const logo = await cargarLogo();
  let x = margen;
  if (logo) {
    const anchoLogo = Math.min((logo.ancho / logo.alto) * 56, 150);
    doc.addImage(logo.dataUrl, logo.formato.toUpperCase(), margen, margen - 4, anchoLogo, (anchoLogo * logo.alto) / logo.ancho, undefined, "FAST");
    x = margen + anchoLogo + 12;
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text(EMPRESA, x, margen + 14);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(100);
  doc.text("Cemento y materiales de construcción", x, margen + 28);
  doc.setTextColor(0);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("ESTADO DE CUENTA", derecha, margen + 10, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.text(periodoTexto(e), derecha, margen + 26, { align: "right" });

  // Cliente y resumen.
  let y = margen + 72;
  doc.setDrawColor(200);
  doc.roundedRect(margen, y, ancho - margen * 2, 70, 4, 4);
  doc.setFontSize(9);
  const linea = (k: string, v: string, xx: number, yy: number, negrita = false) => {
    doc.setFont("helvetica", "bold");
    doc.text(`${k}:`, xx, yy);
    doc.setFont("helvetica", negrita ? "bold" : "normal");
    doc.text(v, xx + 92, yy);
  };
  const mitad = margen + (ancho - margen * 2) / 2 + 10;
  linea("Cliente", e.cliente.nombre, margen + 10, y + 16);
  linea("NIT", formatoNit(e.cliente.nit), margen + 10, y + 30);
  if (e.cliente.direccion) linea("Dirección", e.cliente.direccion.slice(0, 40), margen + 10, y + 44);
  if (e.cliente.telefono) linea("Teléfono", e.cliente.telefono, margen + 10, y + 58);
  linea("Saldo anterior", formatoQuetzales(e.saldoAnterior), mitad, y + 16);
  linea("Facturado", formatoQuetzales(e.cargos), mitad, y + 30);
  linea("Pagado", formatoQuetzales(e.abonos), mitad, y + 44);
  linea(`Saldo al ${formatoDia(e.hasta)}`, formatoQuetzales(e.saldoFinal), mitad, y + 58, true);
  y += 90;

  const estilos = {
    theme: "grid" as const,
    margin: { left: margen, right: margen },
    styles: { font: "helvetica", fontSize: 8.5, cellPadding: 4, lineColor: [214, 211, 209] as [number, number, number], lineWidth: 0.5 },
    headStyles: { fillColor: [41, 37, 36] as [number, number, number], textColor: 255, fontStyle: "bold" as const },
    footStyles: { fillColor: [245, 245, 244] as [number, number, number], textColor: 20, fontStyle: "bold" as const },
  };
  const titulo = (t: string) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text(t, margen, y);
    y += 8;
  };

  titulo("Movimientos");
  autoTable(doc, {
    ...estilos,
    startY: y,
    head: [["Fecha", "Factura", "Detalle", "Cargo", "Abono", "Saldo"]],
    body: [
      [formatoDia(e.desde), "", "Saldo anterior", "", "", formatoQuetzales(e.saldoAnterior)],
      ...e.movimientos.map((m) => [formatoDia(m.fecha), m.documento, m.detalle, m.cargo ? formatoQuetzales(m.cargo) : "", m.abono ? formatoQuetzales(m.abono) : "", formatoQuetzales(m.saldo)]),
    ],
    foot: [["", "", "Totales del periodo", formatoQuetzales(e.cargos), formatoQuetzales(e.abonos), formatoQuetzales(e.saldoFinal)]],
    columnStyles: { 3: { halign: "right" }, 4: { halign: "right" }, 5: { halign: "right", fontStyle: "bold" } },
    didParseCell: (d) => {
      if (d.section !== "body" && d.column.index >= 3) d.cell.styles.halign = "right";
    },
  });
  y = finTabla() + 22;

  if (e.pendientes?.facturas.length) {
    titulo(`Facturas pendientes de pago al ${formatoDia(e.hasta)}`);
    autoTable(doc, {
      ...estilos,
      startY: y,
      head: [["Factura", "Fecha", "Días", "Total", "Pagado", "Saldo"]],
      body: e.pendientes.facturas.map((f) => [formatoFactura(f), formatoDia(f.fecha), String(f.dias), formatoQuetzales(f.total), formatoQuetzales(f.pagado), formatoQuetzales(f.saldo)]),
      foot: [["", "", "", "", "Total", formatoQuetzales(e.pendientes.saldo)]],
      columnStyles: { 2: { halign: "right" }, 3: { halign: "right" }, 4: { halign: "right" }, 5: { halign: "right", fontStyle: "bold" } },
      didParseCell: (d) => {
        if (d.section !== "body" && d.column.index >= 2) d.cell.styles.halign = "right";
      },
    });
    y = finTabla() + 10;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.text(
      TRAMOS.map((t) => `${t.texto}: ${formatoQuetzales(e.pendientes!.tramos[t.valor])}`).join("   ·   "),
      margen,
      y,
    );
    y += 22;
  }

  const despacho = despachoPendiente(e);
  if (despacho.length) {
    titulo("Despachado sin facturar en el periodo");
    autoTable(doc, {
      ...estilos,
      startY: y,
      head: [["Materia prima", "Despachado", "Facturado", "Por facturar"]],
      body: despacho.map((p) => [p.nombre, formatoCantidad(p.despachado), formatoCantidad(p.facturado), formatoCantidad(p.porFacturar)]),
      columnStyles: { 1: { halign: "right" }, 2: { halign: "right" }, 3: { halign: "right", fontStyle: "bold" } },
      didParseCell: (d) => {
        if (d.section === "head" && d.column.index >= 1) d.cell.styles.halign = "right";
      },
    });
  }

  const paginas = doc.getNumberOfPages();
  for (let i = 1; i <= paginas; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(120);
    const alto = doc.internal.pageSize.getHeight();
    doc.text(`Generado el ${new Intl.DateTimeFormat("es-GT", { dateStyle: "long", timeStyle: "short" }).format(new Date())}`, margen, alto - 24);
    doc.text(`Página ${i} de ${paginas}`, derecha, alto - 24, { align: "right" });
    doc.setTextColor(0);
  }
  doc.save(`${archivo(e)}.pdf`);
}
