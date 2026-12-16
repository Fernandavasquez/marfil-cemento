"use client";

import { useEffect, useRef, useState } from "react";
import { cobrosApi, type EstadoCuenta } from "@/lib/api";
import { COLOR_TRAMO } from "@/lib/cobros";
import { EMPRESA } from "@/lib/empresa";
import { descargarEstadoCuentaExcel, descargarEstadoCuentaPdf, despachoPendiente, periodoTexto } from "@/lib/estado-cuenta";
import { formatoCantidad, formatoDia, formatoFactura, formatoNit, formatoQuetzales } from "@/lib/formato";
import { LogoEmpresa } from "./logo-empresa";

/** Estado de cuenta del cliente, para ver, imprimir o descargar en PDF o Excel. */
export function EstadoCuentaVista({
  clienteId,
  desde,
  hasta,
  onCerrar,
}: {
  clienteId: string;
  desde: string;
  hasta: string;
  onCerrar: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [e, setE] = useState<EstadoCuenta | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [generando, setGenerando] = useState<"pdf" | "excel" | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  useEffect(() => {
    let activo = true;
    cobrosApi
      .estadoCuenta({ clienteId, desde, hasta })
      .then((r) => activo && setE(r))
      .catch((err) => activo && setError(err instanceof Error ? err.message : "No se pudo armar el estado de cuenta"));
    return () => {
      activo = false;
    };
  }, [clienteId, desde, hasta]);

  async function descargar(tipo: "pdf" | "excel") {
    if (!e) return;
    setGenerando(tipo);
    setError(null);
    try {
      await (tipo === "pdf" ? descargarEstadoCuentaPdf(e) : descargarEstadoCuentaExcel(e));
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo descargar");
    } finally {
      setGenerando(null);
    }
  }

  const boton = "rounded-md border border-stone-300 bg-white px-4 py-2 text-sm text-stone-700 hover:bg-stone-100 disabled:opacity-50";
  const th = "px-3 py-2";
  const despacho = e ? despachoPendiente(e) : [];

  return (
    <dialog
      ref={ref}
      onCancel={(ev) => {
        ev.preventDefault();
        onCerrar();
      }}
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) onCerrar();
      }}
      aria-label="Estado de cuenta"
      className="factura-dialogo m-auto max-h-[95vh] w-[calc(100%-1rem)] sm:w-[calc(100%-2rem)] max-w-4xl rounded-xl border border-stone-200 bg-stone-100 p-0 text-stone-900 shadow-xl backdrop:bg-stone-900/50"
    >
      <div className="no-imprimir sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b border-stone-200 bg-white px-4 py-3">
        <span className="mr-auto text-sm font-medium">Estado de cuenta{e ? ` · ${e.cliente.nombre}` : ""}</span>
        <button type="button" onClick={() => window.print()} disabled={!e} className={`${boton} max-sm:hidden`}>
          Imprimir
        </button>
        <button type="button" onClick={() => descargar("pdf")} disabled={!e || !!generando} className={boton}>
          {generando === "pdf" ? "Generando…" : <><span className="max-sm:hidden">Descargar </span>PDF</>}
        </button>
        <button type="button" onClick={() => descargar("excel")} disabled={!e || !!generando} className={boton}>
          {generando === "excel" ? "Generando…" : <><span className="max-sm:hidden">Descargar </span>Excel</>}
        </button>
        <button type="button" onClick={onCerrar} className="rounded-md bg-stone-800 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700">
          Cerrar
        </button>
        {error && <p role="alert" className="w-full text-xs text-red-600">{error}</p>}
      </div>

      {!e ? (
        !error && <p className="p-8 text-center text-sm text-stone-500">Armando el estado de cuenta…</p>
      ) : (
        <article id="factura-imprimible" className="m-2 sm:m-4 rounded-lg bg-white p-4 sm:p-8 text-sm shadow-sm">
          <header className="flex flex-wrap items-start justify-between gap-6 border-b border-stone-200 pb-5">
            <div className="flex items-center gap-4">
              <LogoEmpresa className="h-12 w-auto sm:h-16" />
              <div>
                <div className="text-xl font-bold">{EMPRESA}</div>
                <div className="text-xs text-stone-500">Cemento y materiales de construcción</div>
              </div>
            </div>
            <div className="text-right">
              <div className="text-xl font-bold tracking-wide sm:text-2xl">ESTADO DE CUENTA</div>
              <div className="text-stone-600">{periodoTexto(e)}</div>
            </div>
          </header>

          <div className="my-5 grid gap-4 sm:grid-cols-2">
            <dl className="grid grid-cols-[5.5rem_1fr] gap-x-3 gap-y-1 rounded-md border border-stone-200 p-4">
              <dt className="font-semibold">Cliente</dt>
              <dd>{e.cliente.nombre}</dd>
              <dt className="font-semibold">NIT</dt>
              <dd className="font-mono">{formatoNit(e.cliente.nit)}</dd>
              {e.cliente.direccion && (
                <>
                  <dt className="font-semibold">Dirección</dt>
                  <dd>{e.cliente.direccion}</dd>
                </>
              )}
              {e.cliente.telefono && (
                <>
                  <dt className="font-semibold">Teléfono</dt>
                  <dd>{e.cliente.telefono}</dd>
                </>
              )}
            </dl>
            <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 rounded-md border border-stone-200 p-4 tabular-nums">
              <dt>Saldo anterior</dt>
              <dd className="text-right">{formatoQuetzales(e.saldoAnterior)}</dd>
              <dt>+ Facturado en el periodo</dt>
              <dd className="text-right">{formatoQuetzales(e.cargos)}</dd>
              <dt>− Pagado en el periodo</dt>
              <dd className="text-right">{formatoQuetzales(e.abonos)}</dd>
              <dt className="border-t border-stone-200 pt-1 font-bold">Saldo al {formatoDia(e.hasta)}</dt>
              <dd className={`border-t border-stone-200 pt-1 text-right text-base font-bold ${e.saldoFinal > 0 ? "text-red-700" : "text-green-700"}`}>{formatoQuetzales(e.saldoFinal)}</dd>
            </dl>
          </div>

          <h3 className="mb-2 font-semibold">Movimientos</h3>
          <table className="w-full border-collapse tabular-nums">
            <thead>
              <tr className="bg-stone-800 text-left text-white">
                <th className={th}>Fecha</th>
                <th className={th}>Factura</th>
                <th className={th}>Detalle</th>
                <th className={`${th} text-right`}>Cargo</th>
                <th className={`${th} text-right`}>Abono</th>
                <th className={`${th} text-right`}>Saldo</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-stone-200 text-stone-600 italic">
                <td className={th}>{formatoDia(e.desde)}</td>
                <td className={th} />
                <td className={th}>Saldo anterior</td>
                <td className={th} />
                <td className={th} />
                <td className={`${th} text-right font-semibold`}>{formatoQuetzales(e.saldoAnterior)}</td>
              </tr>
              {e.movimientos.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-3 py-4 text-center text-stone-500">Sin facturas ni pagos en el periodo.</td>
                </tr>
              )}
              {e.movimientos.map((m, i) => (
                <tr key={i} className="border-b border-stone-200">
                  <td className={`${th} whitespace-nowrap`}>{formatoDia(m.fecha)}</td>
                  <td className={`${th} font-mono`}>{m.documento}</td>
                  <td className={th}>{m.detalle}</td>
                  <td className={`${th} text-right`}>{m.cargo ? formatoQuetzales(m.cargo) : ""}</td>
                  <td className={`${th} text-right text-green-700`}>{m.abono ? formatoQuetzales(m.abono) : ""}</td>
                  <td className={`${th} text-right font-semibold`}>{formatoQuetzales(m.saldo)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-stone-100 font-bold">
                <td colSpan={3} className={th}>Totales del periodo</td>
                <td className={`${th} text-right`}>{formatoQuetzales(e.cargos)}</td>
                <td className={`${th} text-right`}>{formatoQuetzales(e.abonos)}</td>
                <td className={`${th} text-right`}>{formatoQuetzales(e.saldoFinal)}</td>
              </tr>
            </tfoot>
          </table>

          {e.pendientes && e.pendientes.facturas.length > 0 && (
            <>
              <h3 className="mt-6 mb-2 font-semibold">Facturas pendientes de pago al {formatoDia(e.hasta)}</h3>
              <table className="w-full border-collapse tabular-nums">
                <thead>
                  <tr className="border-b-2 border-stone-300 text-left text-stone-600">
                    <th className={th}>Factura</th>
                    <th className={th}>Fecha</th>
                    <th className={th}>Antigüedad</th>
                    <th className={`${th} text-right`}>Total</th>
                    <th className={`${th} text-right`}>Pagado</th>
                    <th className={`${th} text-right`}>Saldo</th>
                  </tr>
                </thead>
                <tbody>
                  {e.pendientes.facturas.map((f) => (
                    <tr key={f.id} className="border-b border-stone-200">
                      <td className={`${th} font-mono`}>{formatoFactura(f)}</td>
                      <td className={th}>{formatoDia(f.fecha)}</td>
                      <td className={th}>
                        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${COLOR_TRAMO[f.tramo]}`}>{f.dias} días</span>
                      </td>
                      <td className={`${th} text-right`}>{formatoQuetzales(f.total)}</td>
                      <td className={`${th} text-right`}>{formatoQuetzales(f.pagado)}</td>
                      <td className={`${th} text-right font-semibold`}>{formatoQuetzales(f.saldo)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}

          {despacho.length > 0 && (
            <>
              <h3 className="mt-6 mb-1 font-semibold">Despachado sin facturar en el periodo</h3>
              <p className="mb-2 text-xs text-stone-500">Materia prima que salió de bodega para el cliente y todavía no tiene factura.</p>
              <table className="w-full border-collapse tabular-nums">
                <thead>
                  <tr className="border-b-2 border-stone-300 text-left text-stone-600">
                    <th className={th}>Materia prima</th>
                    <th className={`${th} text-right`}>Despachado</th>
                    <th className={`${th} text-right`}>Facturado</th>
                    <th className={`${th} text-right`}>Por facturar</th>
                  </tr>
                </thead>
                <tbody>
                  {despacho.map((p) => (
                    <tr key={p.id} className="border-b border-stone-200">
                      <td className={th}>{p.nombre}</td>
                      <td className={`${th} text-right`}>{formatoCantidad(p.despachado)}</td>
                      <td className={`${th} text-right`}>{formatoCantidad(p.facturado)}</td>
                      <td className={`${th} text-right font-semibold ${p.porFacturar < 0 ? "text-red-700" : ""}`}>{formatoCantidad(p.porFacturar)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </article>
      )}
    </dialog>
  );
}
