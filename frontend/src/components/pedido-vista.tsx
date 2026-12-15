"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { inventarioApi, type MovimientoInventario, type NotaEntrada } from "@/lib/api";
import { EMPRESA } from "@/lib/empresa";
import { formatoCantidad, formatoPrecio, formatoQuetzales } from "@/lib/formato";
import { datosPedido, descargarPedidoExcel, descargarPedidoPdf, filasKardex, titulosExistencia } from "@/lib/pedido";
import { LogoEmpresa } from "./logo-empresa";
import { EstadoNota } from "./notas-tabla";

/** La ficha de un pedido con su kárdex, para ver, imprimir o descargar en PDF o Excel. */
export function PedidoVista({
  nota: n,
  onCerrar,
  acciones,
}: {
  nota: NotaEntrada;
  onCerrar: () => void;
  /** Botones del pedido (Liberar, Facturar…). Al usarlos se cierra la ficha. */
  acciones?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const liberado = n.estado === "liberado";
  const [movimientos, setMovimientos] = useState<MovimientoInventario[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [descargando, setDescargando] = useState<"pdf" | "excel" | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  // Ya liberado: lo que anotó el kárdex. Pendiente: se calcula con la existencia de hoy.
  useEffect(() => {
    if (!liberado) return;
    let activo = true;
    inventarioApi
      .movimientos({ notaId: n.id })
      .then((m) => {
        if (activo) setMovimientos(m);
      })
      .catch((e: Error) => {
        if (activo) setError(`No se pudo leer el kárdex: ${e.message}`);
      });
    return () => {
      activo = false;
    };
  }, [liberado, n.id]);

  const cargandoKardex = liberado && !movimientos && !error;
  const filas = filasKardex(n, movimientos);
  const [antes, despues] = titulosExistencia(n);
  const numero = (v: number | null) => (v === null ? (cargandoKardex ? "…" : "—") : formatoCantidad(v));

  async function descargar(tipo: "pdf" | "excel") {
    setDescargando(tipo);
    setError(null);
    try {
      if (tipo === "pdf") await descargarPedidoPdf(n, filas);
      else await descargarPedidoExcel(n, filas);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo descargar");
    } finally {
      setDescargando(null);
    }
  }

  const boton = "rounded-md border border-stone-300 bg-white px-4 py-2 text-sm text-stone-700 hover:bg-stone-100 disabled:opacity-50";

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
      aria-label={`Pedido ${n.numeroPedido}`}
      className="factura-dialogo m-auto max-h-[95vh] w-[calc(100%-2rem)] max-w-4xl rounded-xl border border-stone-200 bg-stone-100 p-0 text-stone-900 shadow-xl backdrop:bg-stone-900/50"
    >
      <div className="no-imprimir sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b border-stone-200 bg-white px-4 py-3">
        <span className="mr-auto font-mono text-sm font-medium">Pedido {n.numeroPedido}</span>
        {acciones && (
          // Usar un botón del pedido cierra la ficha: la lista se actualiza detrás.
          <div className="flex items-center gap-3 border-r border-stone-200 pr-3" onClick={onCerrar}>
            {acciones}
          </div>
        )}
        <button type="button" onClick={() => window.print()} className={boton}>
          Imprimir
        </button>
        <button type="button" onClick={() => descargar("pdf")} disabled={!!descargando || cargandoKardex} className={boton}>
          {descargando === "pdf" ? "Generando…" : "Descargar PDF"}
        </button>
        <button type="button" onClick={() => descargar("excel")} disabled={!!descargando || cargandoKardex} className={boton}>
          {descargando === "excel" ? "Generando…" : "Descargar Excel"}
        </button>
        <button type="button" onClick={onCerrar} className="rounded-md bg-stone-800 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700">
          Cerrar
        </button>
        {error && <p role="alert" className="w-full text-xs text-red-600">{error}</p>}
      </div>

      <article id="factura-imprimible" className="m-4 rounded-lg bg-white p-8 shadow-sm">
        <header className="flex flex-wrap items-start justify-between gap-6 border-b border-stone-200 pb-5">
          <div className="flex items-center gap-4">
            <LogoEmpresa className="h-16 w-auto" />
            <div>
              <div className="text-xl font-bold">{EMPRESA}</div>
              <div className="text-xs text-stone-500">Nota de entrada de materia prima</div>
            </div>
          </div>
          <div className="text-right">
            <div className="text-2xl font-bold tracking-wide">PEDIDO</div>
            <div className="font-mono text-base font-semibold">N.º {n.numeroPedido}</div>
            <div className="mt-1 flex justify-end">
              <EstadoNota nota={n} compacto />
            </div>
          </div>
        </header>

        <dl className="my-5 grid grid-cols-1 gap-x-8 gap-y-2 rounded-md border border-stone-200 p-4 text-sm sm:grid-cols-2">
          {datosPedido(n).map(([k, v]) => (
            <div key={k} className="grid grid-cols-[9rem_1fr] gap-2">
              <dt className="font-semibold text-stone-600">{k}</dt>
              <dd className={k === "Autorización" || k === "Factura" ? "font-mono" : undefined}>{v}</dd>
            </div>
          ))}
        </dl>

        <div className="mb-2 flex items-baseline justify-between">
          <h3 className="font-semibold">Kárdex del pedido</h3>
          <span className="text-xs text-stone-500">
            {liberado ? "Lo que entró a bodega al liberarlo" : "Lo que entrará a bodega al liberarlo"}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-stone-800 text-left text-white">
                <th className="px-3 py-2">Materia prima</th>
                <th className="px-3 py-2 text-right">Cantidad</th>
                <th className="px-3 py-2 text-right">Precio</th>
                <th className="px-3 py-2 text-right">Subtotal</th>
                <th className="px-3 py-2 text-right">{antes}</th>
                <th className="px-3 py-2 text-right">{despues}</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => (
                <tr key={f.linea.id} className="border-b border-stone-200">
                  <td className="px-3 py-2">
                    {f.linea.producto.nombre} <span className="text-xs text-stone-500">({f.linea.producto.codigo})</span>
                  </td>
                  <td className="px-3 py-2 text-right font-medium text-green-700 tabular-nums">+{formatoCantidad(f.linea.cantidad)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatoPrecio(f.linea.precioUnitario)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatoQuetzales(f.linea.subtotal)}</td>
                  <td className="px-3 py-2 text-right text-stone-500 tabular-nums">{numero(f.antes)}</td>
                  <td className="px-3 py-2 text-right font-semibold tabular-nums">{numero(f.despues)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-stone-100 font-bold">
                <td className="px-3 py-2">TOTAL</td>
                <td className="px-3 py-2 text-right tabular-nums">+{formatoCantidad(n.lineas.reduce((s, l) => s + l.cantidad, 0))}</td>
                <td />
                <td className="px-3 py-2 text-right text-base tabular-nums">{formatoQuetzales(n.total)}</td>
                <td colSpan={2} />
              </tr>
            </tfoot>
          </table>
        </div>
      </article>
    </dialog>
  );
}
