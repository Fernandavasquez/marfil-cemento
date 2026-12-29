"use client";

import { useEffect, useState, type ReactNode } from "react";
import { inventarioApi, type MovimientoInventario, type NotaEntrada } from "@/lib/api";
import { formatoCantidad, formatoPrecio, formatoQuetzales } from "@/lib/formato";
import { datosPedido, descargarPedidoExcel, descargarPedidoPdf, filasKardex, titulosExistencia } from "@/lib/pedido";
import { FichaDialogo } from "./ficha-dialogo";
import { EstadoNota } from "./notas-tabla";

/** La ficha de un pedido con su kárdex, para ver, imprimir o descargar en PDF o Excel. */
export function PedidoVista({ nota: n, onCerrar, acciones }: { nota: NotaEntrada; onCerrar: () => void; acciones?: ReactNode }) {
  const liberado = n.estado === "liberado";
  const [movimientos, setMovimientos] = useState<MovimientoInventario[] | null>(null);
  const [error, setError] = useState<string | null>(null);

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

  return (
    <FichaDialogo
      etiqueta={`Pedido ${n.numeroPedido}`}
      tipo="PEDIDO"
      numero={n.numeroPedido}
      subtitulo="Nota de entrada de materia prima"
      estado={<EstadoNota nota={n} compacto />}
      datos={datosPedido(n)}
      datosMono={["Autorización", "Factura", "SAP"]}
      acciones={acciones}
      listo={!cargandoKardex}
      error={error}
      onPdf={() => descargarPedidoPdf(n, filas)}
      onExcel={() => descargarPedidoExcel(n, filas)}
      onCerrar={onCerrar}
    >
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
    </FichaDialogo>
  );
}
