"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cobrosApi, type Cobro, type Factura } from "@/lib/api";
import { textoForma } from "@/lib/cobros";
import { EMPRESA } from "@/lib/empresa";
import { descargarFacturaExcel, descargarFacturaPdf } from "@/lib/factura-pdf";
import { formatoCantidad, formatoDia, formatoFactura, formatoNit, formatoPrecio, formatoQuetzales, formatoSalida } from "@/lib/formato";
import { quetzalesEnLetras } from "@/lib/numero-letras";
import { LogoEmpresa } from "./logo-empresa";

/** La factura con su formato, para ver, imprimir o descargar en PDF o Excel. */
export function FacturaVista({
  factura: f,
  onCerrar,
  acciones,
}: {
  factura: Factura;
  onCerrar: () => void;
  /** Botones de la factura (Anular). Al usarlos se cierra la vista. */
  acciones?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [generando, setGenerando] = useState<"pdf" | "excel" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const anulada = f.estado === "anulada";
  const [cobros, setCobros] = useState<Cobro[] | null>(null);

  useEffect(() => {
    if (!f.pagado) return;
    let activo = true;
    cobrosApi
      .listar({ facturaId: f.id, estado: "vigente" })
      .then((c) => activo && setCobros(c))
      .catch(() => undefined);
    return () => {
      activo = false;
    };
  }, [f.id, f.pagado]);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  async function descargar(tipo: "pdf" | "excel") {
    setGenerando(tipo);
    setError(null);
    try {
      await (tipo === "pdf" ? descargarFacturaPdf(f) : descargarFacturaExcel(f));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo descargar");
    } finally {
      setGenerando(null);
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
      aria-label={`Factura ${formatoFactura(f)}`}
      className="factura-dialogo m-auto max-h-[95vh] w-[calc(100%-1rem)] sm:w-[calc(100%-2rem)] max-w-3xl rounded-xl border border-stone-200 bg-stone-100 p-0 text-stone-900 shadow-xl backdrop:bg-stone-900/50"
    >
      <div className="no-imprimir sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b border-stone-200 bg-white px-4 py-3">
        <span className="mr-auto text-sm font-medium">Factura {formatoFactura(f)}</span>
        {acciones && (
          // Usar un botón de la factura cierra la vista: la lista se actualiza detrás.
          <div className="flex items-center gap-3 border-r border-stone-200 pr-3" onClick={onCerrar}>
            {acciones}
          </div>
        )}
        <button type="button" onClick={() => window.print()} className={`${boton} max-sm:hidden`}>
          Imprimir
        </button>
        <button type="button" onClick={() => descargar("pdf")} disabled={!!generando} className={boton}>
          {generando === "pdf" ? "Generando…" : <><span className="max-sm:hidden">Descargar </span>PDF</>}
        </button>
        <button type="button" onClick={() => descargar("excel")} disabled={!!generando} className={boton}>
          {generando === "excel" ? "Generando…" : <><span className="max-sm:hidden">Descargar </span>Excel</>}
        </button>
        <button type="button" onClick={onCerrar} className="rounded-md bg-stone-800 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700">
          Cerrar
        </button>
        {error && <p role="alert" className="w-full text-xs text-red-600">{error}</p>}
      </div>

      <article id="factura-imprimible" className="relative m-2 sm:m-4 overflow-hidden rounded-lg bg-white p-4 sm:p-8 shadow-sm">
        {anulada && (
          <div aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="-rotate-[25deg] rounded-lg border-8 border-red-500/40 px-6 text-7xl font-black tracking-widest text-red-500/40">ANULADA</span>
          </div>
        )}
        <header className="flex flex-wrap items-start justify-between gap-6 border-b border-stone-200 pb-5">
          <div className="flex items-center gap-4">
            <LogoEmpresa className="h-12 w-auto sm:h-16" />
            <div>
              <div className="text-xl font-bold">{EMPRESA}</div>
              <div className="text-xs text-stone-500">Cemento y materiales de construcción</div>
            </div>
          </div>
          <div className="sm:text-right">
            <div className="text-xl font-bold tracking-wide sm:text-2xl">FACTURA</div>
            <div className="font-mono text-base font-semibold">
              {f.serie && <>Serie {f.serie} · </>}N.º {f.numero}
            </div>
            <div className="text-sm text-stone-600">Fecha: {formatoDia(f.fecha)}</div>
          </div>
        </header>

        <dl className="my-5 grid grid-cols-[6rem_1fr] gap-x-3 gap-y-1 rounded-md border border-stone-200 p-4 text-sm">
          <dt className="font-semibold">Cliente</dt>
          <dd>{f.cliente.nombre}</dd>
          <dt className="font-semibold">NIT</dt>
          <dd className="font-mono">{formatoNit(f.cliente.nit)}</dd>
          {f.cliente.direccion && (
            <>
              <dt className="font-semibold">Dirección</dt>
              <dd>{f.cliente.direccion}</dd>
            </>
          )}
          {f.cliente.telefono && (
            <>
              <dt className="font-semibold">Teléfono</dt>
              <dd>{f.cliente.telefono}</dd>
            </>
          )}
        </dl>

        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="bg-stone-800 text-left text-white">
              <th className="px-3 py-2 text-right">Cantidad</th>
              <th className="px-3 py-2">Descripción</th>
              <th className="px-3 py-2 text-right">Precio unitario</th>
              <th className="px-3 py-2 text-right">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            {f.lineas.map((l) => (
              <tr key={l.id} className="border-b border-stone-200">
                <td className="px-3 py-2 text-right tabular-nums">{formatoCantidad(l.cantidad)}</td>
                <td className="px-3 py-2">
                  {l.producto.nombre} <span className="text-xs text-stone-500">({l.producto.codigo})</span>
                </td>
                <td className="px-3 py-2 text-right tabular-nums">{formatoPrecio(l.precioUnitario)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{formatoQuetzales(l.subtotal)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-stone-100 font-bold">
              <td colSpan={3} className="px-3 py-2 text-right">TOTAL</td>
              <td className="px-3 py-2 text-right text-base tabular-nums">{formatoQuetzales(f.total)}</td>
            </tr>
          </tfoot>
        </table>

        <p className="mt-4 text-sm">
          <span className="font-semibold">Total en letras:</span> {quetzalesEnLetras(f.total)}
        </p>
        {f.observaciones && (
          <p className="mt-2 text-sm">
            <span className="font-semibold">Observaciones:</span> {f.observaciones}
          </p>
        )}
        {!!f.salidas?.length && (
          <p className="mt-2 text-sm">
            <span className="font-semibold">Salidas de bodega:</span> {f.salidas.map((s) => formatoSalida(s.numero)).join(", ")}
          </p>
        )}
        {anulada && (
          <p className="mt-2 text-sm font-semibold text-red-700">Anulada. Motivo: {f.motivoAnulacion}</p>
        )}
        <p className="mt-8 text-xs text-stone-400">Registrada por {f.registradoPor.nombre}</p>
      </article>

      {!anulada && (
        <section aria-label="Pagos de la factura" className="no-imprimir m-4 mt-0 rounded-lg bg-white p-5 text-sm shadow-sm">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-semibold">Pagos</h3>
            {f.saldo === 0 ? (
              <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800">Pagada</span>
            ) : (
              <span className="tabular-nums">
                Pagado {formatoQuetzales(f.pagado)} · <span className="font-semibold text-red-700">Saldo {formatoQuetzales(f.saldo)}</span>
              </span>
            )}
          </div>
          {f.pagado === 0 ? (
            <p className="mt-1 text-stone-500">Todavía no tiene pagos.</p>
          ) : (
            <ul className="mt-2 divide-y divide-stone-100">
              {(cobros ?? []).map((c) => (
                <li key={c.id} className="flex justify-between gap-3 py-1.5">
                  <span>
                    {formatoDia(c.fecha)} · {textoForma(c.forma)}
                    {c.banco ? ` · ${c.banco.nombre}` : ""}
                    {c.referencia ? <span className="text-stone-500"> · N.º {c.referencia}</span> : null}
                  </span>
                  <span className="font-medium tabular-nums">{formatoQuetzales(c.monto)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </dialog>
  );
}
