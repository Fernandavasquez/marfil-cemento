import type { ReactNode } from "react";
import { textoFormaPago, type NotaEntrada } from "@/lib/api";
import { formatoDia, formatoFecha, formatoPrecio, formatoQuetzales } from "@/lib/formato";

interface Props {
  notas: NotaEntrada[];
  cargando: boolean;
  vacio: string;
  /** Botones por fila (por ejemplo Liberar / Eliminar). */
  acciones?: (nota: NotaEntrada) => ReactNode;
}

/** compacto: solo la etiqueta y una línea, para listas cortas. */
export function EstadoNota({ nota, compacto = false }: { nota: NotaEntrada; compacto?: boolean }) {
  if (nota.estado === "pendiente") {
    return (
      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
        Pendiente
      </span>
    );
  }
  if (compacto) {
    const fecha = nota.facturadoEn ? nota.facturaFecha && formatoDia(nota.facturaFecha) : nota.liberadoEn && formatoFecha(nota.liberadoEn);
    return (
      <div>
        <span
          className={`rounded-full px-2 py-0.5 text-xs font-medium ${nota.facturadoEn ? "bg-sky-100 text-sky-800" : "bg-green-100 text-green-800"}`}
        >
          {nota.facturadoEn ? "Facturado" : "Liberado"}
        </span>
        {fecha && <div className="mt-1 text-xs text-stone-500">{fecha}</div>}
      </div>
    );
  }
  if (nota.facturadoEn) {
    return (
      <div>
        <span className="rounded-full bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-800">Facturado</span>
        <div className="mt-1 font-mono text-xs text-stone-700">{nota.facturaNumero}</div>
        {nota.facturaFecha && <div className="text-xs text-stone-500">{formatoDia(nota.facturaFecha)}</div>}
        {nota.facturaObservaciones && (
          <div className="max-w-48 text-xs text-stone-500 italic">{nota.facturaObservaciones}</div>
        )}
      </div>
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
  const columnas = acciones ? 7 : 6;
  return (
    <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white shadow-sm">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
          <tr>
            <th className="px-4 py-3">Pedido</th>
            <th className="px-4 py-3">Materia prima</th>
            <th className="px-4 py-3">Lugar de entrega</th>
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
            notas.map((n) => (
              <tr key={n.id} className="border-b border-stone-100 align-top last:border-0">
                <td className="px-4 py-3">
                  <div className="font-mono font-medium">{n.numeroPedido}</div>
                  <div className="text-xs text-stone-500" title={`Registrado el ${formatoFecha(n.creadoEn)}`}>{formatoDia(n.fechaPedido)}</div>
                </td>
                <td className="px-4 py-3">
                  <ul className="flex flex-col gap-1.5">
                    {n.lineas.map((l) => (
                      <li key={l.id}>
                        <div className="font-medium">{l.producto.nombre}</div>
                        <div className="text-xs whitespace-nowrap text-stone-500 tabular-nums">
                          {l.cantidad.toLocaleString("es-GT")} × {formatoPrecio(l.precioUnitario)} = {formatoQuetzales(l.subtotal)}
                        </div>
                      </li>
                    ))}
                  </ul>
                </td>
                <td className="px-4 py-3">{n.lugarEntrega}</td>
                <td className="px-4 py-3 text-right font-semibold tabular-nums whitespace-nowrap">{formatoQuetzales(n.total)}</td>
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
