/** PDF y Excel de una factura a cliente. El PDF, tamaño carta vertical. */
import type { Factura, LineaFactura } from "./api";
import { cargarLogo, EMPRESA } from "./empresa";
import { exportarExcel } from "./exportar";
import { formatoCantidad, formatoDia, formatoFactura, formatoNit, formatoPrecio, formatoQuetzales } from "./formato";
import { quetzalesEnLetras } from "./numero-letras";

export async function descargarFacturaPdf(f: Factura) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "letter", compress: true });
  const margen = 40;
  const ancho = doc.internal.pageSize.getWidth();
  const derecha = ancho - margen;

  // Encabezado: logo y empresa a la izquierda; factura, número y fecha a la derecha.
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
  doc.text("Cemento y materiales de construcción", x, margen + 28);
  doc.setTextColor(0);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("FACTURA", derecha, margen + 10, { align: "right" });
  doc.setFontSize(11);
  doc.text(f.serie ? `Serie ${f.serie}  N.º ${f.numero}` : `N.º ${f.numero}`, derecha, margen + 26, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.text(`Fecha: ${formatoDia(f.fecha)}`, derecha, margen + 40, { align: "right" });

  // Datos del cliente en un recuadro.
  let y = margen + 76;
  const filasCliente = datosClienteFactura(f);
  const altoCliente = 14 + filasCliente.length * 14;
  doc.setDrawColor(200);
  doc.roundedRect(margen, y, ancho - margen * 2, altoCliente, 4, 4);
  filasCliente.forEach(([k, v], i) => {
    doc.setFont("helvetica", "bold");
    doc.text(`${k}:`, margen + 10, y + 16 + i * 14);
    doc.setFont("helvetica", "normal");
    doc.text(v, margen + 80, y + 16 + i * 14);
  });
  y += altoCliente + 14;

  autoTable(doc, {
    startY: y,
    margin: { left: margen, right: margen },
    head: [["Cantidad", "Descripción", "Precio unitario", "Subtotal"]],
    body: f.lineas.map((l) => [formatoCantidad(l.cantidad), `${l.producto.nombre}  (${l.producto.codigo})`, formatoPrecio(l.precioUnitario), formatoQuetzales(l.subtotal)]),
    foot: [["", "", "TOTAL", formatoQuetzales(f.total)]],
    theme: "grid",
    styles: { font: "helvetica", fontSize: 9.5, cellPadding: 5, lineColor: [214, 211, 209], lineWidth: 0.5 },
    headStyles: { fillColor: [41, 37, 36], textColor: 255, fontStyle: "bold" },
    footStyles: { fillColor: [245, 245, 244], textColor: 20, fontStyle: "bold", fontSize: 11 },
    columnStyles: { 0: { halign: "right", cellWidth: 70 }, 2: { halign: "right", cellWidth: 95 }, 3: { halign: "right", cellWidth: 100 } },
    didParseCell: (d) => {
      if ((d.section === "head" || d.section === "foot") && d.column.index !== 1) d.cell.styles.halign = "right";
    },
  });
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 16;

  doc.setFontSize(9.5);
  doc.setFont("helvetica", "bold");
  doc.text("Total en letras:", margen, y);
  doc.setFont("helvetica", "normal");
  doc.text(doc.splitTextToSize(quetzalesEnLetras(f.total), ancho - margen * 2 - 80), margen + 80, y);
  y += 24;
  if (f.observaciones) {
    doc.setFont("helvetica", "bold");
    doc.text("Observaciones:", margen, y);
    doc.setFont("helvetica", "normal");
    doc.text(doc.splitTextToSize(f.observaciones, ancho - margen * 2 - 80), margen + 80, y);
    y += 24;
  }

  if (f.estado === "anulada") {
    // Sello de anulada cruzando la hoja.
    doc.setTextColor(220, 38, 38);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(64);
    doc.text("ANULADA", ancho / 2, 430, { align: "center", angle: 30 });
    doc.setFontSize(10);
    doc.text(`Motivo: ${f.motivoAnulacion ?? ""}`, margen, y + 6);
    doc.setTextColor(0);
  }

  doc.setFontSize(8);
  doc.setTextColor(120);
  doc.text(`Registrada por ${f.registradoPor.nombre}`, margen, doc.internal.pageSize.getHeight() - 24);
  doc.save(`factura-${formatoFactura(f)}.pdf`);
}

/** A nombre de quién sale la factura; si es otro, también quién compró. La usan la vista, el PDF y el Excel. */
export function datosClienteFactura(f: Factura): [string, string][] {
  const nit = formatoNit(f.cliente.nit);
  if (f.aNombreDe) {
    return [
      ["A nombre de", f.aNombreDe],
      ["NIT", formatoNit(f.aNombreNit ?? "")],
      ["Compró", `${f.cliente.nombre} · NIT ${nit}`],
    ];
  }
  const datos: [string, string][] = [["Cliente", f.cliente.nombre], ["NIT", nit]];
  if (f.cliente.direccion) datos.push(["Dirección", f.cliente.direccion]);
  if (f.cliente.telefono) datos.push(["Teléfono", f.cliente.telefono]);
  return datos;
}

/** Datos de la factura para el encabezado del Excel. */
function datosFactura(f: Factura): [string, string][] {
  const datos: [string, string][] = [
    ["Factura", f.serie ? `Serie ${f.serie} · N.º ${f.numero}` : `N.º ${f.numero}`],
    ["Fecha", formatoDia(f.fecha)],
    ...datosClienteFactura(f),
  ];
  datos.push(["Estado", f.estado === "anulada" ? `ANULADA · ${f.motivoAnulacion ?? ""}` : "Vigente"]);
  if (f.observaciones) datos.push(["Observaciones", f.observaciones]);
  datos.push(["Total en letras", quetzalesEnLetras(f.total)]);
  datos.push(["Registrada por", f.registradoPor.nombre]);
  return datos;
}

export async function descargarFacturaExcel(f: Factura) {
  await exportarExcel<LineaFactura, LineaFactura>({
    titulo: `Factura ${formatoFactura(f)}`,
    archivo: `factura-${formatoFactura(f)}`,
    datos: datosFactura(f),
    excel: {
      filas: f.lineas,
      columnas: [
        { titulo: "Cantidad", valor: (l) => l.cantidad, tipo: "numero", ancho: 12, total: true },
        { titulo: "Código", valor: (l) => l.producto.codigo, ancho: 10 },
        { titulo: "Descripción", valor: (l) => l.producto.nombre, ancho: 32 },
        { titulo: "Precio unitario", valor: (l) => l.precioUnitario, tipo: "precio", ancho: 16 },
        { titulo: "Subtotal", valor: (l) => l.subtotal, tipo: "dinero", ancho: 16, total: true },
      ],
    },
  });
}
