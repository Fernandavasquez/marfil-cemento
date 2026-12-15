/**
 * Filas, nombres y exportación del control mensual de inventario, con el mismo
 * orden y colores que la hoja de control que se usaba en Excel.
 */
import type { ControlMensual, FilaControl, ProductoControl } from "./api";
import { cargarLogo, EMPRESA } from "./empresa";
import { formatoDia } from "./formato";

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

export const nombreMes = (mes: string) => {
  const [a, m] = mes.split("-");
  return `${MESES[Number(m) - 1]} ${a}`;
};

export interface Concepto {
  clave: keyof FilaControl;
  titulo: (c: ControlMensual) => string;
  /** Color de fondo de la fila (hex sin #), como en la hoja. */
  fondo: string;
  /** Texto blanco/negrita para las filas fuertes. */
  fuerte?: boolean;
  ayuda: string;
}

export const CONCEPTOS: Concepto[] = [
  { clave: "inicial", titulo: (c) => `Inventario ${formatoDia(c.desde)}`, fondo: "C6E0B4", ayuda: "Existencia al empezar el mes (incluye los ajustes con fecha del día 1)" },
  { clave: "compras", titulo: (c) => `Compras ${MESES[Number(c.mes.slice(5)) - 1]}`, fondo: "FCE4D6", ayuda: "Pedidos liberados en el mes" },
  { clave: "total", titulo: () => "Total de inventario", fondo: "70AD47", fuerte: true, ayuda: "Inventario inicial + compras" },
  { clave: "ventas", titulo: () => "Ventas reales", fondo: "D9D9D9", ayuda: "Salidas de bodega del mes" },
  { clave: "ajustes", titulo: () => "Ajustes del mes", fondo: "DDEBF7", ayuda: "Correcciones por conteo físico después del día 1" },
  { clave: "final", titulo: (c) => `Inventario ${formatoDia(c.hasta)}`, fondo: "FFFFFF", ayuda: "Total − ventas reales (± ajustes)" },
  { clave: "facturado", titulo: () => "Total ya facturado", fondo: "FFFF00", ayuda: "Cantidades de las facturas a clientes vigentes del mes" },
  { clave: "porSacar", titulo: () => "Por sacar", fondo: "92D050", ayuda: "Total ya facturado − ventas reales: lo facturado que aún no sale de bodega. Negativo: salió más de lo facturado" },
  { clave: "restanteAnterior", titulo: () => "Restante del mes anterior", fondo: "FF0000", fuerte: true, ayuda: "Pendiente de facturación con que cerró el mes anterior" },
  { clave: "pendiente", titulo: () => "Pendiente de facturación", fondo: "FFFFFF", ayuda: "Restante del mes anterior − por sacar" },
];

/** Las filas que se muestran: "Ajustes del mes" solo si hubo alguno. */
export const conceptosVisibles = (c: ControlMensual) => {
  const hayAjustes = c.categorias.some((cat) => cat.productos.some((p) => p.ajustes !== 0));
  return CONCEPTOS.filter((k) => k.clave !== "ajustes" || hayAjustes);
};

/** "Cemento UGC" en la categoría Cemento se muestra como "UGC". */
export function nombreCorto(producto: Pick<ProductoControl, "nombre">, categoria: string): string {
  const n = producto.nombre.trim();
  const base = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  // También sin la "s" final (Clavos / Clavo). Si el nombre es la categoría misma
  // ("Alambre de amarre" en "Alambre de Amarre"), se deja completo.
  for (const c of [categoria, categoria.replace(/s$/i, "")]) {
    if (c && base(n).startsWith(base(c) + " ")) return n.slice(c.length).trim();
  }
  return n;
}

const marcaArchivo = () => new Date().toLocaleDateString("en-CA");
const ahora = () => new Intl.DateTimeFormat("es-GT", { dateStyle: "long", timeStyle: "short" }).format(new Date());

function descargar(blob: Blob, nombre: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Excel con un bloque por categoría, como la hoja de control. */
export async function exportarControlExcel(c: ControlMensual) {
  const { default: ExcelJS } = await import("exceljs");
  const libro = new ExcelJS.Workbook();
  libro.creator = EMPRESA;
  libro.created = new Date();
  const hoja = libro.addWorksheet(`Control ${c.mes}`, {
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  const conceptos = conceptosVisibles(c);
  const borde = { style: "thin" as const, color: { argb: "FF9CA3AF" } };
  const bordes = { top: borde, left: borde, bottom: borde, right: borde };

  let fila = 1;
  const logo = await cargarLogo();
  if (logo) {
    const alto = 60;
    const id = libro.addImage({ base64: logo.dataUrl, extension: logo.formato });
    hoja.addImage(id, { tl: { col: 0, row: 0 }, ext: { width: (logo.ancho / logo.alto) * alto, height: alto } });
    fila = 5;
  }
  hoja.getCell(fila, 1).value = EMPRESA;
  hoja.getCell(fila, 1).font = { bold: true, size: 14 };
  hoja.getCell(fila + 1, 1).value = `Control de inventario de ${nombreMes(c.mes)}`;
  hoja.getCell(fila + 1, 1).font = { bold: true, size: 12 };
  hoja.getCell(fila + 2, 1).value = `Generado el ${ahora()}`;
  hoja.getCell(fila + 2, 1).font = { size: 9, color: { argb: "FF6B6B6B" } };
  fila += 4;

  hoja.getColumn(1).width = 32;
  let maxColumnas = 1;
  for (const cat of c.categorias) {
    const n = cat.productos.length;
    maxColumnas = Math.max(maxColumnas, n + 1);
    // Nombre de la categoría sobre sus columnas.
    hoja.mergeCells(fila, 2, fila, n + 1);
    const titulo = hoja.getCell(fila, 2);
    titulo.value = cat.nombre.toUpperCase().split("").join(" ");
    titulo.font = { bold: true };
    titulo.alignment = { horizontal: "center" };
    titulo.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFA9D08E" } };
    titulo.border = bordes;
    fila++;
    cat.productos.forEach((p, i) => {
      const celda = hoja.getCell(fila, i + 2);
      celda.value = nombreCorto(p, cat.nombre).toUpperCase();
      celda.font = { bold: true };
      celda.alignment = { horizontal: "center", wrapText: true };
      celda.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFC6E0B4" } };
      celda.border = bordes;
    });
    fila++;
    for (const k of conceptos) {
      const etiqueta = hoja.getCell(fila, 1);
      etiqueta.value = k.titulo(c).toUpperCase();
      cat.productos.forEach((p, i) => {
        const celda = hoja.getCell(fila, i + 2);
        celda.value = p[k.clave];
        celda.numFmt = k.clave === "facturado" || k.clave === "porSacar" ? "#,##0.00" : "#,##0";
      });
      for (let col = 1; col <= n + 1; col++) {
        const celda = hoja.getCell(fila, col);
        celda.fill = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${k.fondo}` } };
        celda.font = { bold: col === 1 || !!k.fuerte, color: { argb: k.clave === "restanteAnterior" ? "FF7F1D1D" : "FF000000" } };
        celda.border = bordes;
      }
      fila++;
    }
    fila += 2;
  }
  for (let col = 2; col <= maxColumnas; col++) hoja.getColumn(col).width = 13;

  const datos = await libro.xlsx.writeBuffer();
  descargar(
    new Blob([datos], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
    `control-inventario-${c.mes}-${marcaArchivo()}.xlsx`,
  );
}

const rgb = (hex: string): [number, number, number] => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];

/** PDF horizontal con un bloque por categoría. */
export async function exportarControlPdf(c: ControlMensual) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "letter", compress: true });
  const margen = 30;
  const anchoPagina = doc.internal.pageSize.getWidth();
  const conceptos = conceptosVisibles(c);

  const logo = await cargarLogo();
  let x = margen;
  const altoLogo = 48;
  if (logo) {
    const anchoLogo = Math.min((logo.ancho / logo.alto) * altoLogo, 130);
    doc.addImage(logo.dataUrl, logo.formato.toUpperCase(), margen, margen - 6, anchoLogo, (anchoLogo * logo.alto) / logo.ancho, undefined, "FAST");
    x = margen + anchoLogo + 14;
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text(EMPRESA, x, margen + 8);
  doc.setFontSize(11);
  doc.text(`Control de inventario de ${nombreMes(c.mes)}`, x, margen + 24);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(110);
  doc.text(`Generado el ${ahora()}`, x, margen + 37);
  doc.setTextColor(0);

  let y = margen + (logo ? altoLogo + 14 : 52);
  const numero = (k: Concepto, v: number) =>
    k.clave === "facturado" || k.clave === "porSacar"
      ? v.toLocaleString("es-GT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      : v.toLocaleString("es-GT");

  for (const cat of c.categorias) {
    autoTable(doc, {
      startY: y,
      margin: { left: margen, right: margen, bottom: 36 },
      head: [
        [{ content: "", styles: { fillColor: 255 } }, { content: cat.nombre.toUpperCase(), colSpan: cat.productos.length, styles: { halign: "center", fillColor: [169, 208, 142] } }],
        ["", ...cat.productos.map((p) => nombreCorto(p, cat.nombre).toUpperCase())],
      ],
      body: conceptos.map((k) => [k.titulo(c).toUpperCase(), ...cat.productos.map((p) => numero(k, p[k.clave]))]),
      theme: "grid",
      rowPageBreak: "avoid",
      styles: { font: "helvetica", fontSize: 7, cellPadding: 2.5, lineColor: [156, 163, 175], lineWidth: 0.4, halign: "right" },
      headStyles: { fillColor: [198, 224, 180], textColor: 20, fontStyle: "bold", halign: "center" },
      columnStyles: { 0: { halign: "left", fontStyle: "bold", cellWidth: 140 } },
      didParseCell: (d) => {
        if (d.section !== "body") return;
        const k = conceptos[d.row.index];
        d.cell.styles.fillColor = rgb(k.fondo);
        if (k.fuerte) d.cell.styles.fontStyle = "bold";
        if (k.clave === "restanteAnterior") d.cell.styles.textColor = [127, 29, 29];
      },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 14;
  }

  const paginas = doc.getNumberOfPages();
  for (let p = 1; p <= paginas; p++) {
    doc.setPage(p);
    doc.setFontSize(8);
    doc.setTextColor(120);
    doc.text(`${EMPRESA} · Control de inventario de ${nombreMes(c.mes)}`, margen, doc.internal.pageSize.getHeight() - 18);
    doc.text(`Página ${p} de ${paginas}`, anchoPagina - margen, doc.internal.pageSize.getHeight() - 18, { align: "right" });
  }
  doc.save(`control-inventario-${c.mes}-${marcaArchivo()}.pdf`);
}
