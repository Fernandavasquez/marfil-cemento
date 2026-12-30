/**
 * Exporta listados a Excel (ExcelJS) y PDF (jsPDF), en el navegador.
 * Las librerías se cargan solo al exportar, para no hacer más pesada la app.
 */
import { cargarLogo, EMPRESA } from "./empresa";
import { formatoPrecio, formatoQuetzales } from "./formato";

export { EMPRESA };


export type TipoColumna = "texto" | "dinero" | "precio" | "numero";

export interface Columna<T> {
  titulo: string;
  valor: (fila: T) => string | number | null | undefined;
  tipo?: TipoColumna;
  /** Ancho aproximado en caracteres (Excel). */
  ancho?: number;
  /** Suma la columna en la fila de totales. */
  total?: boolean;
}

export interface Tabla<T> {
  filas: T[];
  columnas: Columna<T>[];
}

export interface Reporte<T, P = T> {
  titulo: string;
  /** Nombre del archivo sin extensión. */
  archivo: string;
  /** Filtros aplicados, p. ej. ["Estado: Por recoger"]. */
  filtros?: string[];
  /** Datos del documento en el encabezado del Excel, uno por línea (p. ej. ["Pago", "Abasto"]). */
  datos?: [string, string][];
  excel: Tabla<T>;
  /** Si se omite, el PDF usa la misma tabla que el Excel. */
  pdf?: Tabla<P>;
}

const FORMATO_EXCEL: Record<TipoColumna, string | undefined> = {
  texto: undefined,
  dinero: '"Q"#,##0.00',
  precio: '"Q"#,##0.00##',
  numero: "#,##0",
};

const ahora = () =>
  new Intl.DateTimeFormat("es-GT", { dateStyle: "long", timeStyle: "short" }).format(new Date());

const marcaArchivo = () => new Date().toLocaleDateString("en-CA");

function sumar<T>(filas: T[], col: Columna<T>): number {
  // En centavos para no acumular errores de coma flotante.
  return filas.reduce((c, f) => c + Math.round(Number(col.valor(f) ?? 0) * 100), 0) / 100;
}

export function descargar(blob: Blob, nombre: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportarExcel<T, P>(reporte: Reporte<T, P>) {
  const { default: ExcelJS } = await import("exceljs");
  const { filas, columnas } = reporte.excel;
  const libro = new ExcelJS.Workbook();
  libro.creator = EMPRESA;
  libro.created = new Date();
  const hoja = libro.addWorksheet(reporte.titulo.slice(0, 31), {
    views: [{ state: "frozen", ySplit: 0 }],
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });

  // Encabezado: logo (si existe), empresa, título, fecha y filtros.
  let filaInicio = 1;
  const logo = await cargarLogo();
  if (logo) {
    const alto = 70;
    const id = libro.addImage({ base64: logo.dataUrl, extension: logo.formato });
    hoja.addImage(id, { tl: { col: 0, row: 0 }, ext: { width: (logo.ancho / logo.alto) * alto, height: alto } });
    hoja.getRow(1).height = 20;
    filaInicio = 5;
  }
  const ultimaColumna = Math.max(columnas.length, 1);
  const encabezado = [
    { texto: EMPRESA, fuente: { bold: true, size: 14 } },
    { texto: reporte.titulo, fuente: { bold: true, size: 12 } },
    { texto: `Generado el ${ahora()}`, fuente: { size: 9, color: { argb: "FF6B6B6B" } } },
    ...(reporte.filtros?.length
      ? [{ texto: `Filtros: ${reporte.filtros.join(" · ")}`, fuente: { size: 9, color: { argb: "FF6B6B6B" } } }]
      : []),
    ...(reporte.datos ?? []).map(([k, v]) => ({ texto: `${k}: ${v}`, fuente: { size: 10 } })),
  ];
  encabezado.forEach((linea, i) => {
    const fila = hoja.getRow(filaInicio + i);
    const celda = fila.getCell(1);
    celda.value = linea.texto;
    celda.font = linea.fuente;
  });
  const filaTitulos = filaInicio + encabezado.length + 1;
  hoja.views = [{ state: "frozen", ySplit: filaTitulos }];

  // Títulos de columna.
  const titulos = hoja.getRow(filaTitulos);
  columnas.forEach((c, i) => {
    const celda = titulos.getCell(i + 1);
    celda.value = c.titulo;
    celda.font = { bold: true, color: { argb: "FFFFFFFF" } };
    celda.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF292524" } };
    celda.alignment = { vertical: "middle", wrapText: true };
    hoja.getColumn(i + 1).width = c.ancho ?? Math.max(12, c.titulo.length + 2);
    if (c.tipo && c.tipo !== "texto") celda.alignment = { ...celda.alignment, horizontal: "right" };
  });
  titulos.height = 22;

  // Datos.
  filas.forEach((f, n) => {
    const fila = hoja.getRow(filaTitulos + 1 + n);
    columnas.forEach((c, i) => {
      const celda = fila.getCell(i + 1);
      const valor = c.valor(f);
      celda.value = valor === undefined || valor === null || valor === "" ? null : valor;
      const formato = FORMATO_EXCEL[c.tipo ?? "texto"];
      if (formato) celda.numFmt = formato;
    });
  });

  // Totales.
  if (columnas.some((c) => c.total)) {
    const fila = hoja.getRow(filaTitulos + filas.length + 1);
    fila.getCell(1).value = "Total";
    columnas.forEach((c, i) => {
      if (!c.total) return;
      const celda = fila.getCell(i + 1);
      celda.value = sumar(filas, c);
      celda.numFmt = FORMATO_EXCEL[c.tipo ?? "numero"] ?? "#,##0.00";
    });
    fila.font = { bold: true };
    fila.eachCell((celda) => {
      celda.border = { top: { style: "thin" } };
    });
  }
  hoja.autoFilter = {
    from: { row: filaTitulos, column: 1 },
    to: { row: filaTitulos + Math.max(filas.length, 1), column: ultimaColumna },
  };

  const datos = await libro.xlsx.writeBuffer();
  descargar(
    new Blob([datos], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
    `${reporte.archivo}-${marcaArchivo()}.xlsx`,
  );
}

function textoPdf(valor: string | number | null | undefined, tipo: TipoColumna = "texto"): string {
  if (valor === null || valor === undefined || valor === "") return "";
  if (typeof valor === "number") {
    if (tipo === "dinero") return formatoQuetzales(valor);
    if (tipo === "precio") return formatoPrecio(valor);
    return valor.toLocaleString("es-GT");
  }
  return valor;
}

export async function exportarPdf<T, P>(reporte: Reporte<T, P>) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const { filas, columnas } = (reporte.pdf ?? reporte.excel) as unknown as Tabla<P>;
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "letter", compress: true });
  const margen = 36;
  const anchoPagina = doc.internal.pageSize.getWidth();

  // Encabezado: logo a la izquierda y textos a su lado.
  const logo = await cargarLogo();
  let x = margen;
  const altoLogo = 54;
  if (logo) {
    const anchoLogo = Math.min((logo.ancho / logo.alto) * altoLogo, 140);
    doc.addImage(logo.dataUrl, logo.formato.toUpperCase(), margen, margen - 6, anchoLogo, (anchoLogo * logo.alto) / logo.ancho, undefined, "FAST");
    x = margen + anchoLogo + 14;
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text(EMPRESA, x, margen + 8);
  doc.setFontSize(12);
  doc.text(reporte.titulo, x, margen + 26);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(110);
  doc.text(`Generado el ${ahora()}`, x, margen + 40);
  if (reporte.filtros?.length) {
    const lineas = doc.splitTextToSize(`Filtros: ${reporte.filtros.join(" · ")}`, anchoPagina - x - margen);
    doc.text(lineas, x, margen + 52);
  }
  doc.setTextColor(0);

  const derecha = (c: Columna<P>) => c.tipo && c.tipo !== "texto";
  const totales = columnas.some((c) => c.total)
    ? [columnas.map((c, i) => (c.total ? textoPdf(sumar(filas, c), c.tipo ?? "numero") : i === 0 ? "Total" : ""))]
    : undefined;

  autoTable(doc, {
    startY: margen + (logo ? altoLogo + 16 : 66),
    margin: { left: margen, right: margen, bottom: 40 },
    head: [columnas.map((c) => c.titulo)],
    body: filas.map((f) => columnas.map((c) => textoPdf(c.valor(f), c.tipo))),
    foot: totales,
    showFoot: "lastPage",
    theme: "grid",
    styles: { font: "helvetica", fontSize: 8, cellPadding: 4, lineColor: [214, 211, 209], lineWidth: 0.5, valign: "top" },
    headStyles: { fillColor: [41, 37, 36], textColor: 255, fontStyle: "bold" },
    footStyles: { fillColor: [245, 245, 244], textColor: 20, fontStyle: "bold" },
    alternateRowStyles: { fillColor: [250, 250, 249] },
    columnStyles: Object.fromEntries(
      columnas.map((c, i) => [i, derecha(c) ? { halign: "right" as const } : {}]),
    ),
    didParseCell: (dato) => {
      if ((dato.section === "head" || dato.section === "foot") && derecha(columnas[dato.column.index])) {
        dato.cell.styles.halign = "right";
      }
    },
  });

  // Número de página en cada hoja.
  const paginas = doc.getNumberOfPages();
  for (let p = 1; p <= paginas; p++) {
    doc.setPage(p);
    doc.setFontSize(8);
    doc.setTextColor(120);
    doc.text(`${EMPRESA} · ${reporte.titulo}`, margen, doc.internal.pageSize.getHeight() - 20);
    doc.text(`Página ${p} de ${paginas}`, anchoPagina - margen, doc.internal.pageSize.getHeight() - 20, {
      align: "right",
    });
  }

  doc.save(`${reporte.archivo}-${marcaArchivo()}.pdf`);
}
