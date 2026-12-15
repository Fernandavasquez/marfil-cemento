"use client";

import { useEffect, useRef, useState } from "react";
import { exportarExcel, exportarPdf, type Reporte } from "@/lib/exportar";

interface Props<T, P> {
  /** Arma el reporte al momento de exportar, con lo que se ve en pantalla. */
  reporte?: () => Reporte<T, P>;
  /** En lugar de un reporte de tabla, exportaciones propias (p. ej. el control mensual). */
  acciones?: { excel: () => Promise<void>; pdf: () => Promise<void> };
  /** Cuántas filas hay; sin filas el botón se desactiva. */
  cantidad: number;
}

/** Botón "Exportar" con las opciones Excel y PDF. */
export function ExportarBoton<T, P = T>({ reporte, acciones, cantidad }: Props<T, P>) {
  const [abierto, setAbierto] = useState(false);
  const [generando, setGenerando] = useState<"excel" | "pdf" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const contenedor = useRef<HTMLDivElement>(null);

  // Cierra el menú al hacer clic fuera o con Esc.
  useEffect(() => {
    if (!abierto) return;
    const alClic = (e: MouseEvent) => {
      if (!contenedor.current?.contains(e.target as Node)) setAbierto(false);
    };
    const alTecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAbierto(false);
    };
    document.addEventListener("mousedown", alClic);
    document.addEventListener("keydown", alTecla);
    return () => {
      document.removeEventListener("mousedown", alClic);
      document.removeEventListener("keydown", alTecla);
    };
  }, [abierto]);

  async function exportar(tipo: "excel" | "pdf") {
    setAbierto(false);
    setGenerando(tipo);
    setError(null);
    try {
      if (acciones) {
        await acciones[tipo]();
      } else if (reporte) {
        const datos = reporte();
        await (tipo === "excel" ? exportarExcel(datos) : exportarPdf(datos));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo generar el archivo");
    } finally {
      setGenerando(null);
    }
  }

  const opcion = "flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-stone-100";

  return (
    <div ref={contenedor} className="relative inline-flex flex-col items-end">
      <button
        type="button"
        onClick={() => setAbierto((a) => !a)}
        disabled={cantidad === 0 || generando !== null}
        aria-haspopup="menu"
        aria-expanded={abierto}
        title={cantidad === 0 ? "No hay datos para exportar" : undefined}
        className="inline-flex items-center gap-2 rounded-md border border-stone-300 bg-white px-3 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden>
          <path d="M12 3v12M7 10l5 5 5-5M5 21h14" />
        </svg>
        {generando ? `Generando ${generando === "excel" ? "Excel" : "PDF"}…` : "Exportar"}
      </button>
      {abierto && (
        <div role="menu" className="absolute top-full right-0 z-20 mt-1 w-44 overflow-hidden rounded-md border border-stone-200 bg-white py-1 shadow-lg">
          <button role="menuitem" type="button" onClick={() => exportar("excel")} className={opcion}>
            <span className="rounded bg-green-700 px-1.5 py-0.5 text-[10px] font-bold text-white">XLSX</span>
            Excel
          </button>
          <button role="menuitem" type="button" onClick={() => exportar("pdf")} className={opcion}>
            <span className="rounded bg-red-700 px-1.5 py-0.5 text-[10px] font-bold text-white">PDF</span>
            PDF
          </button>
        </div>
      )}
      {error && <p role="alert" className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}
