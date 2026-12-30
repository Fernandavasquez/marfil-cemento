/** El resumen diario de una cuenta: saldo inicial, lo que entró, lo que salió y subtotal de cada día. */
import type { HistorialBanco, MovimientoBanco } from "./api";

export interface DiaBanco {
  /** AAAA-MM-DD */
  fecha: string;
  /** Con cuánto empezó. Null si aún no se conocía el saldo. */
  inicial: number | null;
  /** Veces que ese día se anotó lo que dice el banco. */
  saldos: MovimientoBanco[];
  entradas: MovimientoBanco[];
  salidas: MovimientoBanco[];
  entro: number;
  salio: number;
  cierre: number | null;
}

const sumar = (filas: MovimientoBanco[]) => filas.reduce((c, m) => c + Math.round(m.monto * 100), 0) / 100;

/** Del día más antiguo al más reciente. Los anulados no aparecen. */
export function diasDelBanco(h: Pick<HistorialBanco, "saldoAnterior" | "movimientos">): DiaBanco[] {
  const porFecha = new Map<string, MovimientoBanco[]>();
  for (const m of h.movimientos) if (!m.anulado) porFecha.set(m.fecha, [...(porFecha.get(m.fecha) ?? []), m]);
  let saldo = h.saldoAnterior;
  return [...porFecha].map(([fecha, filas]) => {
    const inicial = saldo;
    saldo = filas.at(-1)!.saldo;
    // Lo anterior al primer saldo anotado se ve, pero no suma: ya iba incluido en él.
    const cuentan = filas.filter((m) => m.saldo !== null);
    const entradas = filas.filter((m) => m.tipo === "deposito" || m.tipo === "cobro");
    const salidas = filas.filter((m) => m.tipo === "retiro" || m.tipo === "pedido");
    return {
      fecha,
      inicial,
      saldos: filas.filter((m) => m.tipo === "saldo"),
      entradas,
      salidas,
      entro: sumar(entradas.filter((m) => cuentan.includes(m))),
      salio: sumar(salidas.filter((m) => cuentan.includes(m))),
      cierre: saldo,
    };
  });
}

/** Como se lee en la hoja: "Depósito · Antonio", "Pago de Hierro", "Pago de abasto · Pedido 0112". */
export function textoResumen(m: MovimientoBanco): string {
  if (m.tipo === "deposito") return `Depósito · ${m.detalle}`;
  if (m.tipo === "retiro") return m.detalle ?? "Retiro";
  if (m.tipo === "cobro") return `Cobro de ${m.documento}${m.detalle ? ` · ${m.detalle}` : ""}`;
  if (m.tipo === "pedido") return `${m.detalle?.startsWith("Abasto") ? "Pago de abasto" : "Pago de nota de crédito"} · Pedido ${m.documento}`;
  return "Saldo anotado";
}

type Color = "subtotal" | "entra" | "sale" | "saldo";
interface FilaResumen {
  color: Color;
  fecha: string | null;
  texto: string;
  documento: string | null;
  monto: number | null;
  /** Saldo + lo que entró, o el total de lo que salió, en la última línea del grupo. */
  total: number | null;
  /** Es el interés de la fila anterior. */
  interes?: boolean;
}

const restar = (a: number, b: number) => (Math.round(a * 100) - Math.round(b * 100)) / 100;

export function filasResumen(dias: DiaBanco[]): FilaResumen[] {
  const filas: FilaResumen[] = [];
  const subtotal = (monto: number | null) => filas.push({ color: "subtotal", fecha: null, texto: "SUBTOTAL", documento: null, monto, total: null });
  for (const d of dias) {
    subtotal(d.inicial);
    for (const m of d.saldos) filas.push({ color: "saldo", fecha: d.fecha, texto: "Saldo anotado según el banco", documento: null, monto: m.monto, total: null });
    for (const [color, lista] of [["entra", d.entradas], ["sale", d.salidas]] as const) {
      for (const m of lista) {
        filas.push({ color, fecha: d.fecha, texto: textoResumen(m), documento: m.referencia, monto: restar(m.monto, m.interes ?? 0), total: null });
        if (m.interes) filas.push({ color, fecha: null, texto: "Interés", documento: null, monto: m.interes, total: null, interes: true });
      }
      if (lista.length) filas.at(-1)!.total = color === "sale" ? d.salio : d.cierre === null ? null : (Math.round(d.cierre * 100) + Math.round(d.salio * 100)) / 100;
    }
  }
  if (dias.length) subtotal(dias.at(-1)!.cierre);
  return filas;
}

const dia = (f: string) => f.split("-").reverse().join("/");
const COLOR: Record<Color, string> = { subtotal: "FF000000", entra: "FF2E7D32", sale: "FFC55A11", saldo: "FF000000" };

export async function exportarResumenExcel(h: HistorialBanco, filtros: string[]) {
  const [{ default: ExcelJS }, { descargar, EMPRESA }] = await Promise.all([import("exceljs"), import("./exportar")]);
  const libro = new ExcelJS.Workbook();
  libro.creator = EMPRESA;
  const hoja = libro.addWorksheet("Resumen", { views: [{ state: "frozen", ySplit: 4 }], pageSetup: { fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
  hoja.columns = [{ width: 13 }, { width: 42 }, { width: 20 }, { width: 18 }, { width: 18 }];
  hoja.addRow([EMPRESA]).font = { bold: true, size: 14 };
  hoja.addRow([`Resumen de ${h.banco.nombre} · ${h.banco.cuenta}`]).font = { bold: true, size: 12 };
  hoja.addRow([filtros.join(" · ")]).font = { size: 9, color: { argb: "FF6B6B6B" } };
  const pintar = (n: number, argb: string, hasta: number) => {
    for (let c = 1; c <= hasta; c++) hoja.getCell(n, c).fill = { type: "pattern", pattern: "solid", fgColor: { argb } };
  };
  const titulos = hoja.addRow(["FECHA", "DESCRIPCIÓN", "NO. DOC.", "MONTO", "TOTAL"]);
  titulos.font = { bold: true };
  titulos.alignment = { horizontal: "center" };
  pintar(titulos.number, "FF66CCFF", 5);
  for (const f of filasResumen(diasDelBanco(h))) {
    const fila = hoja.addRow([f.fecha && dia(f.fecha), f.texto, f.documento, f.monto ?? "Sin anotar", f.total]);
    fila.font = { color: { argb: COLOR[f.color] }, bold: f.color === "subtotal" };
    fila.getCell(1).font = { color: { argb: "FF000000" } };
    fila.getCell(5).font = { color: { argb: COLOR[f.color] }, bold: true };
    fila.getCell(1).alignment = { horizontal: "right" };
    fila.getCell(2).alignment = { horizontal: "center", wrapText: true };
    fila.getCell(3).alignment = { horizontal: "center" };
    fila.getCell(4).alignment = { horizontal: "right" };
    for (const c of [4, 5]) fila.getCell(c).numFmt = '"Q" #,##0.00';
    if (f.color === "subtotal") pintar(fila.number, "FFC6EFCE", 4);
  }
  descargar(
    new Blob([await libro.xlsx.writeBuffer()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
    `resumen-banco-${new Date().toLocaleDateString("en-CA")}.xlsx`,
  );
}

export async function exportarResumenPdf(h: HistorialBanco, filtros: string[]) {
  const { exportarPdf } = await import("./exportar");
  await exportarPdf<FilaResumen, FilaResumen>({
    titulo: `Resumen de ${h.banco.nombre}`,
    archivo: "resumen-banco",
    filtros: [`Cuenta: ${h.banco.cuenta}`, ...filtros],
    excel: {
      filas: filasResumen(diasDelBanco(h)),
      columnas: [
        { titulo: "Fecha", valor: (f) => f.fecha && dia(f.fecha) },
        { titulo: "Descripción", valor: (f) => f.texto },
        { titulo: "N.º doc.", valor: (f) => f.documento },
        { titulo: "Entra", valor: (f) => (f.color === "entra" ? f.monto : null), tipo: "dinero" },
        { titulo: "Sale", valor: (f) => (f.color === "sale" ? f.monto : null), tipo: "dinero" },
        { titulo: "Saldo", valor: (f) => (f.color === "subtotal" || f.color === "saldo" ? (f.monto ?? "Sin anotar") : null), tipo: "dinero" },
      ],
    },
  });
}
