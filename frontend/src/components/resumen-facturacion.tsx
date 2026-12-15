"use client";

import { Fragment, useEffect, useState } from "react";
import { resumenFacturacionApi, type ResumenFacturacion } from "@/lib/api";
import { formatoCantidad, formatoDia, formatoNit, formatoQuetzales } from "@/lib/formato";
import { reporteResumenClientes } from "@/lib/reportes";
import { ExportarBoton } from "./exportar-boton";

/**
 * Por cliente: lo que salió de bodega contra lo que ya se le facturó, y lo que falta.
 * Las facturas no se ligan a una salida: se comparan las cantidades del periodo.
 */
export function ResumenFacturacionClientes({ version }: { version: number }) {
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [resumen, setResumen] = useState<ResumenFacturacion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [abiertos, setAbiertos] = useState<Set<string>>(new Set());

  useEffect(() => {
    let activo = true;
    resumenFacturacionApi
      .ver({ desde, hasta })
      .then((r) => {
        if (activo) {
          setResumen(r);
          setError(null);
        }
      })
      .catch((e: Error) => {
        if (activo) setError(e.message);
      });
    return () => {
      activo = false;
    };
  }, [desde, hasta, version]);

  const alternar = (id: string) =>
    setAbiertos((a) => {
      const nuevo = new Set(a);
      if (nuevo.has(id)) nuevo.delete(id);
      else nuevo.add(id);
      return nuevo;
    });

  const input = "rounded-md border border-stone-300 bg-white px-3 py-2 text-sm focus:border-stone-500 focus:outline-none";
  const etiqueta = "flex flex-col gap-1 text-xs font-medium text-stone-600";
  const periodo = desde || hasta ? `Fechas: ${desde ? formatoDia(desde) : "inicio"} a ${hasta ? formatoDia(hasta) : "hoy"}` : "Todo lo registrado";
  const conPendiente = resumen?.clientes.filter((c) => c.montoPorFacturar > 0).length ?? 0;

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="mr-auto">
          <h2 className="text-lg font-semibold">Facturado y por facturar, por cliente</h2>
          <p className="text-xs text-stone-500">Lo despachado en salidas de bodega contra lo facturado. {periodo}.</p>
        </div>
        <label className={etiqueta}>
          Desde
          <input type="date" value={desde} max={hasta || undefined} onChange={(e) => setDesde(e.target.value)} className={input} />
        </label>
        <label className={etiqueta}>
          Hasta
          <input type="date" value={hasta} min={desde || undefined} onChange={(e) => setHasta(e.target.value)} className={input} />
        </label>
        {resumen && (
          <ExportarBoton
            cantidad={resumen.clientes.length}
            reporte={() => reporteResumenClientes(resumen.clientes, [periodo])}
          />
        )}
      </div>

      {error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      {resumen && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-green-300 bg-green-50 p-4 text-green-900 shadow-sm">
              <div className="text-xs font-semibold tracking-wide uppercase">Ya facturado</div>
              <div className="mt-1 text-2xl font-semibold tabular-nums">{formatoQuetzales(resumen.montoFacturado)}</div>
              <div className="text-sm">facturas vigentes</div>
            </div>
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-900 shadow-sm">
              <div className="text-xs font-semibold tracking-wide uppercase">Por facturar</div>
              <div className="mt-1 text-2xl font-semibold tabular-nums">{formatoQuetzales(resumen.montoPorFacturar)}</div>
              <div className="text-sm">
                {conPendiente} cliente{conPendiente === 1 ? "" : "s"} · a precio de venta actual
              </div>
            </div>
            <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-semibold tracking-wide text-stone-500 uppercase">Total</div>
              <div className="mt-1 text-2xl font-semibold tabular-nums">
                {formatoQuetzales((Math.round(resumen.montoFacturado * 100) + Math.round(resumen.montoPorFacturar * 100)) / 100)}
              </div>
              <div className="text-sm text-stone-600">facturado + por facturar</div>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
                <tr>
                  <th className="px-4 py-3">Cliente</th>
                  <th className="px-4 py-3 text-right">Ya facturado</th>
                  <th className="px-4 py-3 text-right">Por facturar</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {resumen.clientes.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-stone-500">No hay salidas ni facturas en estas fechas.</td>
                  </tr>
                ) : (
                  resumen.clientes.map((c) => {
                    const abierto = abiertos.has(c.id);
                    return (
                      <Fragment key={c.id}>
                        <tr className="cursor-pointer border-b border-stone-100 hover:bg-stone-50" onClick={() => alternar(c.id)}>
                          <td className="px-4 py-3">
                            <div className="font-medium">{c.nombre}</div>
                            <div className="text-xs text-stone-500">NIT {formatoNit(c.nit)}</div>
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums">{formatoQuetzales(c.montoFacturado)}</td>
                          <td className={`px-4 py-3 text-right font-semibold tabular-nums ${c.montoPorFacturar > 0 ? "text-amber-700" : "text-stone-400"}`}>
                            {formatoQuetzales(c.montoPorFacturar)}
                            {c.sinPrecio && (
                              <div className="text-xs font-normal text-red-600">Hay materia prima sin precio de venta</div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right text-xs text-stone-500">
                            <button type="button" aria-expanded={abierto} className="hover:underline">
                              {abierto ? "Ocultar" : "Ver detalle"}
                            </button>
                          </td>
                        </tr>
                        {abierto && (
                          <tr className="border-b border-stone-100 bg-stone-50/60">
                            <td colSpan={4} className="px-4 py-3">
                              <table className="w-full text-xs">
                                <thead className="text-stone-500">
                                  <tr>
                                    <th className="py-1 text-left">Materia prima</th>
                                    <th className="py-1 text-right">Despachado</th>
                                    <th className="py-1 text-right">Facturado</th>
                                    <th className="py-1 text-right">Por facturar</th>
                                    <th className="py-1 text-right">Facturado Q</th>
                                    <th className="py-1 text-right">Por facturar Q</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {c.productos.map((p) => (
                                    <tr key={p.id} className="border-t border-stone-200">
                                      <td className="py-1.5">
                                        {p.nombre} <span className="text-stone-400">{p.codigo}</span>
                                      </td>
                                      <td className="py-1.5 text-right tabular-nums">{formatoCantidad(p.despachado)}</td>
                                      <td className="py-1.5 text-right tabular-nums">{formatoCantidad(p.facturado)}</td>
                                      <td
                                        className={`py-1.5 text-right font-medium tabular-nums ${p.porFacturar > 0 ? "text-amber-700" : p.porFacturar < 0 ? "text-sky-700" : "text-stone-400"}`}
                                        title={p.porFacturar < 0 ? "Se facturó más de lo que salió de bodega" : undefined}
                                      >
                                        {formatoCantidad(p.porFacturar)}
                                      </td>
                                      <td className="py-1.5 text-right tabular-nums">{formatoQuetzales(p.montoFacturado)}</td>
                                      <td className="py-1.5 text-right tabular-nums">
                                        {p.sinPrecio ? <span className="text-red-600">sin precio</span> : formatoQuetzales(p.montoPorFacturar)}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                              <p className="mt-2 text-[11px] text-stone-500">
                                Por facturar negativo (en azul): se le facturó más de lo que ha salido de bodega.
                              </p>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })
                )}
              </tbody>
              {resumen.clientes.length > 0 && (
                <tfoot className="border-t border-stone-200 bg-stone-50 font-semibold">
                  <tr>
                    <td className="px-4 py-3">Total ({resumen.clientes.length} clientes)</td>
                    <td className="px-4 py-3 text-right tabular-nums">{formatoQuetzales(resumen.montoFacturado)}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-amber-700">{formatoQuetzales(resumen.montoPorFacturar)}</td>
                    <td />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </>
      )}
    </section>
  );
}
