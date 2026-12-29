/** PDF de una ficha (pedido, salida…): encabezado con logo, recuadro de datos y una tabla. */
import { cargarLogo, EMPRESA } from "./empresa";

export interface FichaPdf {
  /** Lo que es, en grande a la derecha: "PEDIDO", "SALIDA". */
  tipo: string;
  numero: string;
  /** Bajo el nombre de la empresa. */
  subtitulo: string;
  estado: string;
  datos: [string, string][];
  tituloTabla: string;
  head: string[];
  body: string[][];
  foot: string[];
  /** Aviso bajo la tabla, p. ej. que un comprobante no es factura. */
  nota?: string;
  /** Nombre del archivo sin extensión. */
  archivo: string;
}

export async function descargarFichaPdf(f: FichaPdf) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "letter", compress: true });
  const margen = 40;
  const ancho = doc.internal.pageSize.getWidth();
  const derecha = ancho - margen;

  // Encabezado: logo y empresa a la izquierda; tipo, número y estado a la derecha.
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
  doc.text(f.subtitulo, x, margen + 28);
  doc.setTextColor(0);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text(f.tipo, derecha, margen + 10, { align: "right" });
  doc.setFontSize(11);
  doc.text(`N.º ${f.numero}`, derecha, margen + 26, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.text(f.estado, derecha, margen + 40, { align: "right" });

  // Datos en dos columnas dentro de un recuadro.
  let y = margen + 76;
  const mitad = Math.ceil(f.datos.length / 2);
  const columnas = [f.datos.slice(0, mitad), f.datos.slice(mitad)];
  const anchoColumna = (ancho - margen * 2) / 2;
  doc.setFontSize(9);
  const alturas = columnas.map((col) =>
    col.reduce((h, [, v]) => h + 13 * doc.splitTextToSize(v, anchoColumna - 110).length + 3, 0),
  );
  const altoCaja = Math.max(...alturas) + 12;
  doc.setDrawColor(200);
  doc.roundedRect(margen, y, ancho - margen * 2, altoCaja, 4, 4);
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

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text(f.tituloTabla, margen, y);
  y += 8;
  const ultima = f.head.length - 1;
  autoTable(doc, {
    startY: y,
    margin: { left: margen, right: margen },
    head: [f.head],
    body: f.body,
    foot: [f.foot],
    theme: "grid",
    styles: { font: "helvetica", fontSize: 9, cellPadding: 5, lineColor: [214, 211, 209], lineWidth: 0.5 },
    headStyles: { fillColor: [41, 37, 36], textColor: 255, fontStyle: "bold" },
    footStyles: { fillColor: [245, 245, 244], textColor: 20, fontStyle: "bold" },
    columnStyles: { [ultima]: { fontStyle: "bold" } },
    // La primera columna es texto; las demás, números a la derecha.
    didParseCell: (d) => {
      if (d.column.index > 0) d.cell.styles.halign = "right";
    },
  });

  if (f.nota) {
    const alto = doc.internal.pageSize.getHeight();
    let yNota = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 22;
    if (yNota > alto - 60) {
      doc.addPage();
      yNota = margen + 10;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.text(doc.splitTextToSize(f.nota, ancho - margen * 2), margen, yNota);
  }

  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(120);
  doc.text(
    `Generado el ${new Intl.DateTimeFormat("es-GT", { dateStyle: "long", timeStyle: "short" }).format(new Date())}`,
    margen,
    doc.internal.pageSize.getHeight() - 24,
  );
  doc.save(`${f.archivo}.pdf`);
}
