"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { salidasApi, type Salida } from "@/lib/api";
import { formatoDia, formatoSalida } from "@/lib/formato";

/** Pide el motivo antes de anular. La salida se conserva y su materia prima regresa a la existencia. */
export function AnularSalidaDialogo({
  salida,
  onCerrar,
  onAnulada,
}: {
  salida: Salida;
  onCerrar: () => void;
  onAnulada: (s: Salida) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [motivo, setMotivo] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setGuardando(true);
    try {
      onAnulada(await salidasApi.anular(salida.id, motivo.trim()));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al anular");
      setGuardando(false);
    }
  }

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
      aria-labelledby="anular-salida-titulo"
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-stone-200 bg-white p-0 text-stone-900 shadow-xl backdrop:bg-stone-900/50"
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-4 p-6">
        <div>
          <h2 id="anular-salida-titulo" className="text-lg font-semibold">Anular la salida {formatoSalida(salida.numero)}</h2>
          <p className="text-sm text-stone-600">
            {salida.cliente.nombre} · {formatoDia(salida.fecha)}. Se conserva en la lista como anulada y su materia prima regresa a la existencia. No se puede deshacer.
          </p>
        </div>
        <label className="flex flex-col gap-1 text-xs font-medium text-stone-600">
          Motivo
          <input
            required
            autoFocus
            maxLength={200}
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Ej. Se registró al cliente equivocado"
            className="w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm focus:border-stone-500 focus:outline-none"
          />
        </label>
        {error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <div className="flex justify-end gap-3">
          <button type="button" onClick={onCerrar} className="rounded-md border border-stone-300 px-4 py-2 text-sm text-stone-700 hover:bg-stone-100">
            Cancelar
          </button>
          <button
            type="submit"
            disabled={guardando || !motivo.trim()}
            className="rounded-md bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
          >
            {guardando ? "Anulando…" : "Anular salida"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
