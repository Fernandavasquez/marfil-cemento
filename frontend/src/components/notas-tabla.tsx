import type { ReactNode } from "react";
import { textoFormaPago, type NotaEntrada } from "@/lib/api";
import { formatoFecha, formatoPrecio, formatoQuetzales } from "@/lib/formato";

interface Props {
  notas: NotaEntrada[];
  cargando: boolean;
  vacio: string;
  /** Botones por fila (por ejemplo Liberar / Eliminar). */
  acciones?: (nota: NotaEntrada) => ReactNode;
}

export function EstadoNota({ nota }: { nota: NotaEntrada }) {
  if (nota.estado === "pendiente") {
    return (
      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
        Pendiente
      </span>
    );
  }
  return (
    <div>
      <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800">
        Liberado
      </span>
      {nota.liberadoEn && (
        <div className="mt-1 text-xs text-stone-500">
          {formatoFecha(nota.liberadoEn)}
          {nota.liberadoPor && ` · ${nota.liberadoPor.nombre}`}
        </div>
      )}
    </div>
  );
}

export function NotasTabla({ notas, cargando, vacio, acciones }: Props) {
  const columnas = acciones ? 9 : 8;
  return (
    <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white shadow-sm">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
          <tr>
            <th className="px-4 py-3">Pedido</th>
            <th className="px-4 py-3">Materia prima</th>
            <th className="px-4 py-3">Lugar de entrega</th>
            <th className="px-4 py-3 text-right">Cantidad</th>
            <th className="px-4 py-3 text-right">Precio c/u</th>
            <th className="px-4 py-3 text-right">Subtotal</th>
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
            notas.map((n) => (
              <tr key={n.id} className="border-b border-stone-100 align-top last:border-0">
                <td className="px-4 py-3">
                  <div className="font-mono font-medium">{n.numeroPedido}</div>
                  <div className="text-xs text-stone-500">{formatoFecha(n.creadoEn)}</div>
                </td>
                <td className="px-4 py-3">{n.producto.nombre}</td>
                <td className="px-4 py-3">{n.lugarEntrega}</td>
                <td className="px-4 py-3 text-right">{n.cantidad.toLocaleString("es-GT")}</td>
                <td className="px-4 py-3 text-right">{formatoPrecio(n.precioUnitario)}</td>
                <td className="px-4 py-3 text-right font-medium">{formatoQuetzales(n.subtotal)}</td>
                <td className="px-4 py-3">
                  <div className="font-medium">{textoFormaPago(n.formaPago)}</div>
                  <div className="text-xs text-stone-600">
                    {n.banco}
                    {n.cuenta && ` · ${n.cuenta}`}
                  </div>
                  <div className="font-mono text-xs text-stone-500">{n.autorizacion}</div>
                </td>
                <td className="px-4 py-3">
                  <EstadoNota nota={n} />
                </td>
                {acciones && <td className="px-4 py-3 text-right whitespace-nowrap">{acciones(n)}</td>}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
