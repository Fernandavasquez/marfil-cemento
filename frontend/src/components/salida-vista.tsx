"use client";

import { useEffect, useState, type ReactNode } from "react";
import { inventarioApi, type MovimientoInventario, type Salida } from "@/lib/api";
import { formatoCantidad, formatoDia, formatoPrecio, formatoQuetzales, formatoSalida } from "@/lib/formato";
import { datosSalida, descargarComprobantePdf, descargarSalidaExcel, descargarSalidaPdf, filasKardexSalida, llevaComprobante } from "@/lib/salida";
import { FichaDialogo } from "./ficha-dialogo";

/** La ficha de una salida de bodega con su kárdex, para ver, imprimir o descargar. */
export function SalidaVista({ salida: s, onCerrar, acciones }: { salida: Salida; onCerrar: () => void; acciones?: ReactNode }) {
  const [movimientos, setMovimientos] = useState<MovimientoInventario[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let activo = true;
    inventarioApi
      .movimientos({ salidaId: s.id })
      .then((m) => {
        if (activo) setMovimientos(m);
      })
      .catch((e: Error) => {
        if (activo) setError(`No se pudo leer el kárdex: ${e.message}`);
      });
    return () => {
      activo = false;
    };
  }, [s.id]);

  const anulada = s.estado === "anulada";
  const cargandoKardex = !movimientos && !error;
  const filas = filasKardexSalida(s, movimientos);
  const numero = (v: number | null) => (v === null ? (cargandoKardex ? "…" : "—") : formatoCantidad(v));

  return (
    <FichaDialogo
      etiqueta={`Salida ${formatoSalida(s.numero)}`}
      tipo="SALIDA"
      numero={formatoSalida(s.numero)}
      subtitulo="Salida de bodega"
      estado={
        <span className="flex items-center gap-2 text-sm text-stone-600">
          {anulada && <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">Anulada</span>}
          {formatoDia(s.fecha)}
        </span>
      }
      datos={datosSalida(s)}
      datosMono={["NIT"]}
      acciones={acciones}
      listo={!cargandoKardex}
      error={error}
      onComprobante={llevaComprobante(s) ? () => descargarComprobantePdf(s) : undefined}
      onPdf={() => descargarSalidaPdf(s, filas)}
      onExcel={() => descargarSalidaExcel(s, filas)}
      onCerrar={onCerrar}
    >
      <div className="mb-2 flex items-baseline justify-between">
        <h3 className="font-semibold">Kárdex de la salida</h3>
        <span className="text-xs text-stone-500">{anulada ? "Lo que se había registrado; ya regresó a la existencia" : "Lo que salió de bodega"}</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="bg-stone-800 text-left text-white">
              <th className="px-3 py-2">Materia prima</th>
              <th className="px-3 py-2 text-right">Cantidad</th>
              <th className="px-3 py-2 text-right">Precio</th>
              <th className="px-3 py-2 text-right">Subtotal</th>
              <th className="px-3 py-2 text-right">Existencia antes</th>
              <th className="px-3 py-2 text-right">Quedó en</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => (
              <tr key={f.linea.id} className="border-b border-stone-200">
                <td className="px-3 py-2">
                  {f.linea.producto.nombre} <span className="text-xs text-stone-500">({f.linea.producto.codigo})</span>
                </td>
                <td className="px-3 py-2 text-right font-medium text-red-700 tabular-nums">−{formatoCantidad(f.linea.cantidad)}</td>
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
              <td className="px-3 py-2 text-right tabular-nums">−{formatoCantidad(s.lineas.reduce((t, l) => t + l.cantidad, 0))}</td>
              <td />
              <td className="px-3 py-2 text-right text-base tabular-nums">{formatoQuetzales(s.total)}</td>
              <td colSpan={2} />
            </tr>
          </tfoot>
        </table>
      </div>
    </FichaDialogo>
  );
}
