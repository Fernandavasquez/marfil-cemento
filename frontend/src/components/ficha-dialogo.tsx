"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { EMPRESA } from "@/lib/empresa";
import { LogoEmpresa } from "./logo-empresa";

interface Props {
  /** Texto de la barra y nombre de la ventana: "Pedido 9900009". */
  etiqueta: string;
  /** En grande a la derecha: "PEDIDO", "SALIDA". */
  tipo: string;
  numero: string;
  subtitulo: string;
  estado: ReactNode;
  datos: [string, string][];
  /** Datos que se muestran con letra de máquina (números de documento). */
  datosMono?: string[];
  /** Botones del documento (Liberar, Anular…). Al usarlos se cierra la ficha. */
  acciones?: ReactNode;
  /** Mientras sea false, no se puede descargar (p. ej. falta leer el kárdex). */
  listo: boolean;
  error?: string | null;
  /** Comprobante para el cliente, si el documento lo lleva. */
  onComprobante?: () => Promise<void>;
  onPdf: () => Promise<void>;
  onExcel: () => Promise<void>;
  onCerrar: () => void;
  children: ReactNode;
}

/** Ventana con la ficha de un documento, para ver, imprimir o descargar en PDF o Excel. */
export function FichaDialogo({ etiqueta, tipo, numero, subtitulo, estado, datos, datosMono = [], acciones, listo, error, onComprobante, onPdf, onExcel, onCerrar, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [descargando, setDescargando] = useState<"pdf" | "excel" | "comprobante" | null>(null);
  const [errorDescarga, setErrorDescarga] = useState<string | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  async function descargar(tipoArchivo: "pdf" | "excel" | "comprobante") {
    setDescargando(tipoArchivo);
    setErrorDescarga(null);
    try {
      await (tipoArchivo === "comprobante" ? onComprobante?.() : tipoArchivo === "pdf" ? onPdf() : onExcel());
    } catch (e) {
      setErrorDescarga(e instanceof Error ? e.message : "No se pudo descargar");
    } finally {
      setDescargando(null);
    }
  }

  const boton = "rounded-md border border-stone-300 bg-white px-4 py-2 text-sm text-stone-700 hover:bg-stone-100 disabled:opacity-50";
  // Con el botón de comprobante no cabe todo en una línea: los de descarga se acortan.
  const prefijo = onComprobante ? "hidden" : "max-sm:hidden";
  const aviso = errorDescarga ?? error;

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onCerrar();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCerrar();
      }}
      aria-label={etiqueta}
      className="factura-dialogo m-auto max-h-[95vh] w-[calc(100%-1rem)] sm:w-[calc(100%-2rem)] max-w-4xl rounded-xl border border-stone-200 bg-stone-100 p-0 text-stone-900 shadow-xl backdrop:bg-stone-900/50"
    >
      <div className="no-imprimir sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b border-stone-200 bg-white px-4 py-3">
        <span className="mr-auto font-mono text-sm font-medium">{etiqueta}</span>
        {acciones && (
          // Usar un botón del documento cierra la ficha: la lista se actualiza detrás.
          <div className="flex items-center gap-3 border-r border-stone-200 pr-3" onClick={onCerrar}>
            {acciones}
          </div>
        )}
        {onComprobante && (
          <button type="button" onClick={() => descargar("comprobante")} disabled={!!descargando} className="rounded-md bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700 disabled:opacity-50">
            {descargando === "comprobante" ? "Generando…" : "Comprobante"}
          </button>
        )}
        <button type="button" onClick={() => window.print()} className={`${boton} max-sm:hidden`}>
          Imprimir
        </button>
        <button type="button" onClick={() => descargar("pdf")} disabled={!!descargando || !listo} className={boton}>
          {descargando === "pdf" ? "Generando…" : <><span className={prefijo}>Descargar </span>PDF</>}
        </button>
        <button type="button" onClick={() => descargar("excel")} disabled={!!descargando || !listo} className={boton}>
          {descargando === "excel" ? "Generando…" : <><span className={prefijo}>Descargar </span>Excel</>}
        </button>
        <button type="button" onClick={onCerrar} className="rounded-md bg-stone-800 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700">
          Cerrar
        </button>
        {aviso && <p role="alert" className="w-full text-xs text-red-600">{aviso}</p>}
      </div>

      <article id="factura-imprimible" className="m-2 sm:m-4 rounded-lg bg-white p-4 sm:p-8 shadow-sm">
        <header className="flex flex-wrap items-start justify-between gap-6 border-b border-stone-200 pb-5">
          <div className="flex items-center gap-4">
            <LogoEmpresa className="h-12 w-auto sm:h-16" />
            <div>
              <div className="text-xl font-bold">{EMPRESA}</div>
              <div className="text-xs text-stone-500">{subtitulo}</div>
            </div>
          </div>
          <div className="sm:text-right">
            <div className="text-xl font-bold tracking-wide sm:text-2xl">{tipo}</div>
            <div className="font-mono text-base font-semibold">N.º {numero}</div>
            <div className="mt-1 flex sm:justify-end">{estado}</div>
          </div>
        </header>

        <dl className="my-5 grid grid-cols-1 gap-x-8 gap-y-2 rounded-md border border-stone-200 p-4 text-sm sm:grid-cols-2">
          {datos.map(([k, v]) => (
            <div key={k} className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-2 sm:grid-cols-[9rem_minmax(0,1fr)]">
              <dt className="font-semibold text-stone-600">{k}</dt>
              <dd className={`break-words ${datosMono.includes(k) ? "font-mono" : ""}`}>{v}</dd>
            </div>
          ))}
        </dl>

        {children}
      </article>
    </dialog>
  );
}
