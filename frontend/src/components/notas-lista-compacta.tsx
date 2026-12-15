"use client";

import { Fragment, useEffect, useState, type ReactNode } from "react";
import { inventarioApi, textoFormaPago, type MovimientoInventario, type NotaEntrada } from "@/lib/api";
import { formatoCantidad, formatoDia, formatoFecha, formatoPrecio, formatoQuetzales } from "@/lib/formato";
import { EstadoNota } from "./notas-tabla";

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

/** Lista corta de pedidos: al hacer clic en uno se abre su detalle y su kárdex. */
export function NotasListaCompacta({ notas, cargando, vacio, acciones }: Props) {
  const [abierto, setAbierto] = useState<string | null>(null);
  const columnas = acciones ? 7 : 6;

  return (
    <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white shadow-sm">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
          <tr>
            <th className="w-8 px-2 py-3" />
            <th className="px-4 py-3">Pedido</th>
            <th className="px-4 py-3">Materia prima</th>
            <th className="px-4 py-3 text-right">Total</th>
            <th className="px-4 py-3">Pago</th>
            <th className="px-4 py-3">Estado</th>
            {acciones && <th className="px-4 py-3" />}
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
            notas.map((n) => {
              const esta = abierto === n.id;
              const unidades = n.lineas.reduce((s, l) => s + l.cantidad, 0);
              return (
                <Fragment key={n.id}>
                  <tr
                    onClick={() => setAbierto(esta ? null : n.id)}
                    className={`cursor-pointer border-b border-stone-100 hover:bg-stone-50 ${esta ? "bg-stone-50" : ""}`}
                  >
                    <td className="px-2 py-3 text-center text-stone-400">
                      <button
                        type="button"
                        aria-expanded={esta}
                        aria-label={esta ? `Ocultar el detalle del pedido ${n.numeroPedido}` : `Ver el detalle del pedido ${n.numeroPedido}`}
                        className={`inline-block transition-transform ${esta ? "rotate-90" : ""}`}
                      >
                        ▶
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-mono font-medium">{n.numeroPedido}</div>
                      <div className="text-xs text-stone-500">{formatoDia(n.fechaPedido)}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium">{resumenMateria(n)}</div>
                      <div className="text-xs text-stone-500">{formatoCantidad(unidades)} unidades</div>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold whitespace-nowrap tabular-nums">{formatoQuetzales(n.total)}</td>
                    <td className="px-4 py-3">{textoFormaPago(n.formaPago)}</td>
                    <td className="px-4 py-3">
                      <EstadoNota nota={n} compacto />
                    </td>
                    {acciones && (
                      // Los botones no abren el detalle.
                      <td className="px-4 py-3 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        {acciones(n)}
                      </td>
                    )}
                  </tr>
                  {esta && (
                    <tr className="border-b border-stone-200 bg-stone-50/70">
                      <td colSpan={columnas} className="px-4 pt-2 pb-5">
                        <DetalleNota nota={n} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}

function Dato({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium tracking-wide text-stone-500 uppercase">{titulo}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

function DetalleNota({ nota }: { nota: NotaEntrada }) {
  const liberado = nota.estado === "liberado";
  const [movimientos, setMovimientos] = useState<MovimientoInventario[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Ya liberado: lo que dice el kárdex. Pendiente: lo que pasará al liberarlo.
  useEffect(() => {
    if (!liberado) return;
    let activo = true;
    inventarioApi
      .movimientos({ notaId: nota.id })
      .then((m) => activo && setMovimientos(m))
      .catch((e: Error) => activo && setError(e.message));
    return () => {
      activo = false;
    };
  }, [liberado, nota.id]);

  const porProducto = new Map(movimientos?.map((m) => [m.producto.id, m]));

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_17rem]">
      <div className="overflow-hidden rounded-lg border border-stone-200 bg-white">
        <div className="flex items-baseline justify-between border-b border-stone-200 px-4 py-2">
          <h3 className="text-sm font-semibold">Kárdex del pedido</h3>
          <span className="text-xs text-stone-500">
            {liberado ? "Lo que entró a bodega al liberarlo" : "Lo que entrará a bodega al liberarlo"}
          </span>
        </div>
        <table className="w-full text-sm">
          <thead className="text-xs text-stone-500">
            <tr>
              <th className="px-4 py-2 text-left">Materia prima</th>
              <th className="px-4 py-2 text-right">Cantidad</th>
              <th className="px-4 py-2 text-right">Precio</th>
              <th className="px-4 py-2 text-right">Subtotal</th>
              <th className="px-4 py-2 text-right">{liberado ? "Existencia antes" : "Existencia hoy"}</th>
              <th className="px-4 py-2 text-right">{liberado ? "Quedó en" : "Quedará en"}</th>
            </tr>
          </thead>
          <tbody>
            {nota.lineas.map((l) => {
              const m = porProducto.get(l.producto.id);
              const antes = liberado ? (m ? m.stockResultante - m.cantidad : null) : l.producto.stock;
              const despues = liberado ? (m?.stockResultante ?? null) : l.producto.stock + l.cantidad;
              return (
                <tr key={l.id} className="border-t border-stone-100">
                  <td className="px-4 py-2">
                    <span className="font-medium">{l.producto.nombre}</span>{" "}
                    <span className="text-xs text-stone-400">{l.producto.codigo}</span>
                  </td>
                  <td className="px-4 py-2 text-right font-medium text-green-700 tabular-nums">+{formatoCantidad(l.cantidad)}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{formatoPrecio(l.precioUnitario)}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{formatoQuetzales(l.subtotal)}</td>
                  <td className="px-4 py-2 text-right text-stone-500 tabular-nums">
                    {antes === null ? (liberado && !movimientos && !error ? "…" : "—") : formatoCantidad(antes)}
                  </td>
                  <td className="px-4 py-2 text-right font-semibold tabular-nums">
                    {despues === null ? (liberado && !movimientos && !error ? "…" : "—") : formatoCantidad(despues)}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot className="border-t border-stone-200 bg-stone-50 font-semibold">
            <tr>
              <td className="px-4 py-2">Total</td>
              <td className="px-4 py-2 text-right tabular-nums">+{formatoCantidad(nota.lineas.reduce((s, l) => s + l.cantidad, 0))}</td>
              <td />
              <td className="px-4 py-2 text-right tabular-nums">{formatoQuetzales(nota.total)}</td>
              <td colSpan={2} />
            </tr>
          </tfoot>
        </table>
        {error && <p className="px-4 py-2 text-xs text-red-700">No se pudo leer el kárdex: {error}</p>}
      </div>

      <dl className="flex flex-col gap-3 rounded-lg border border-stone-200 bg-white p-4">
        <Dato titulo="Lugar de entrega">{nota.lugarEntrega}</Dato>
        <Dato titulo="Pago">
          {textoFormaPago(nota.formaPago)}
          <div className="text-xs text-stone-600">
            {nota.banco}
            {nota.cuenta && ` · ${nota.cuenta}`}
          </div>
          <div className="font-mono text-xs text-stone-500">{nota.autorizacion}</div>
        </Dato>
        <Dato titulo="Registrado">
          {formatoFecha(nota.creadoEn)}
          {nota.registradoPor && <span className="text-stone-500"> · {nota.registradoPor.nombre}</span>}
        </Dato>
        <Dato titulo="Estado">
          <EstadoNota nota={nota} />
        </Dato>
      </dl>
    </div>
  );
}
