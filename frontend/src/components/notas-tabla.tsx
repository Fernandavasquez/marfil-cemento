import type { NotaEntrada } from "@/lib/api";
import { formatoDia, formatoFecha } from "@/lib/formato";

/** compacto: solo la etiqueta y una línea, para listas cortas. */
export function EstadoNota({ nota, compacto = false }: { nota: NotaEntrada; compacto?: boolean }) {
  if (nota.estado === "pendiente") {
    return (
      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
        Por recoger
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
        {nota.facturaSap && <div className="font-mono text-xs text-stone-700">SAP {nota.facturaSap}</div>}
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
