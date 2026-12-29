"use client";

import { useState, type ReactNode } from "react";
import { textoFormaPago, type NotaEntrada } from "@/lib/api";
import { formatoCantidad, formatoDia, formatoQuetzales } from "@/lib/formato";
import { EstadoNota } from "./notas-tabla";
import { PedidoVista } from "./pedido-vista";

interface Props {
  notas: NotaEntrada[];
  cargando: boolean;
  vacio: string;
  /** Botones por fila (por ejemplo Liberar / Eliminar). */
  acciones?: (nota: NotaEntrada) => ReactNode;
}

/** Resumen de una línea: "Cemento gris 42.5 kg y 3 más". */
function resumenMateria(n: NotaEntrada) {
  const [primera, ...resto] = n.lineas;
  if (!primera) return "—";
  return resto.length ? `${primera.producto.nombre} y ${resto.length} más` : primera.producto.nombre;
}

/** Lista corta de pedidos: al hacer clic en uno se abre su ficha, con su kárdex y para descargarla. */
export function NotasListaCompacta({ notas, cargando, vacio, acciones }: Props) {
  const [viendoId, setViendoId] = useState<string | null>(null);
  // Se busca en la lista actual para que la ficha muestre siempre los datos al día.
  const viendo = notas.find((n) => n.id === viendoId) ?? null;
  // La columna aparece solo si algún pedido ya tiene quién lo recogió.
  const conRecogida = notas.some((n) => n.piloto);
  const columnas = conRecogida ? 7 : 6;

  return (
    <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white shadow-sm">
      {viendo && <PedidoVista nota={viendo} onCerrar={() => setViendoId(null)} acciones={acciones?.(viendo)} />}
      <table className="w-full text-left text-sm">
        <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
          <tr>
            <th className="px-4 py-3">Pedido</th>
            <th className="px-4 py-3">Materia prima</th>
            <th className="px-4 py-3 text-right">Total</th>
            <th className="px-4 py-3">Pago</th>
            <th className="px-4 py-3">Estado</th>
            {conRecogida && <th className="px-4 py-3">Recogió</th>}
            <th className="px-4 py-3" />
          </tr>
        </thead>
        <tbody>
          {cargando ? (
            <tr>
              <td colSpan={columnas} className="px-4 py-6 text-center text-stone-500">Cargando…</td>
            </tr>
          ) : notas.length === 0 ? (
            <tr>
              <td colSpan={columnas} className="px-4 py-6 text-center text-stone-500">{vacio}</td>
            </tr>
          ) : (
            notas.map((n) => (
              <tr
                key={n.id}
                onClick={() => setViendoId(n.id)}
                className="cursor-pointer border-b border-stone-100 last:border-0 hover:bg-amber-50/60"
                title="Ver la ficha del pedido"
              >
                <td className="px-4 py-3">
                  <div className="font-mono font-medium">{n.numeroPedido}</div>
                  <div className="text-xs text-stone-500">{formatoDia(n.fechaPedido)}</div>
                </td>
                <td className="px-4 py-3">
                  <div className="font-medium">{resumenMateria(n)}</div>
                  <div className="text-xs text-stone-500">{formatoCantidad(n.lineas.reduce((s, l) => s + l.cantidad, 0))} unidades</div>
                </td>
                <td className="px-4 py-3 text-right font-semibold whitespace-nowrap tabular-nums">{formatoQuetzales(n.total)}</td>
                <td className="px-4 py-3">{textoFormaPago(n.formaPago)}</td>
                <td className="px-4 py-3">
                  <EstadoNota nota={n} compacto />
                </td>
                {conRecogida && (
                  <td className="px-4 py-3">
                    {n.piloto ? (
                      <>
                        <div>
                          {n.piloto} <span className="font-mono text-xs whitespace-nowrap text-stone-600">{n.placa}</span>
                        </div>
                        <div className="text-xs text-stone-500">Destino: {n.destino}</div>
                      </>
                    ) : (
                      <span className="text-stone-400">—</span>
                    )}
                  </td>
                )}
                {/* Los botones de la fila no abren la ficha. */}
                <td className="px-4 py-3 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                  <div className="flex items-center justify-end gap-3">
                    {acciones?.(n)}
                    <button
                      type="button"
                      onClick={() => setViendoId(n.id)}
                      aria-label={`Ver el pedido ${n.numeroPedido}`}
                      className="rounded-md border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100"
                    >
                      Ver
                    </button>
                  </div>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
