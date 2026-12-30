"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { inventarioApi, type Producto } from "@/lib/api";
import { formatoCantidad, formatoDia, hoyLocal } from "@/lib/formato";

/**
 * Conteo físico de una materia prima: la existencia de esa fecha pasa a ser la contada y el
 * sistema anota la diferencia como ajuste; lo que se movió después sigue contando. Sirve para el inventario inicial y para corregir.
 */
export function AjustarExistenciaDialogo({
  producto,
  onCerrar,
  onAjustado,
}: {
  producto: Producto;
  onCerrar: () => void;
  onAjustado: (mensaje: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [existencia, setExistencia] = useState("");
  const [fecha, setFecha] = useState(hoyLocal);
  const [motivo, setMotivo] = useState(producto.stock === 0 ? "Inventario inicial" : "");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const dialogo = ref.current;
    if (dialogo && !dialogo.open) dialogo.showModal();
  }, []);

  /** Lo que había en la fecha elegida, según el sistema. */
  const [habia, setHabia] = useState<{ fecha: string; existencia: number; hoy: number } | null>(null);
  useEffect(() => {
    if (!fecha) return;
    let activo = true;
    inventarioApi
      .existenciaEn(producto.id, fecha)
      .then((h) => {
        if (!activo) return;
        setHabia({ fecha, ...h });
        setError(null);
      })
      .catch((e: Error) => activo && setError(e.message));
    return () => {
      activo = false;
    };
  }, [producto.id, fecha]);

  const contada = existencia === "" ? null : Number(existencia);
  const base = habia?.fecha === fecha ? habia : null;
  const diferencia = contada === null || !base ? null : contada - base.existencia;
  const quedara = base && diferencia !== null ? base.hoy + diferencia : null;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (contada === null || quedara === null) return;
    setGuardando(true);
    try {
      await inventarioApi.ajustar({ productoId: producto.id, existencia: contada, fecha, motivo: motivo.trim() || undefined });
      onAjustado(`${producto.nombre}: conteo de ${formatoCantidad(contada)} guardado. Hoy hay ${formatoCantidad(quedara)}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al ajustar");
      setGuardando(false);
    }
  }

  const input =
    "w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm focus:border-stone-500 focus:outline-none";
  const etiqueta = "flex flex-col gap-1 text-xs font-medium text-stone-600";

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
      aria-labelledby="ajustar-titulo"
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-stone-200 bg-white p-0 text-stone-900 shadow-xl backdrop:bg-stone-900/50"
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-4 p-6">
        <div>
          <h2 id="ajustar-titulo" className="text-lg font-semibold">Ajustar existencia</h2>
          <p className="text-sm text-stone-600">
            {producto.nombre} · hoy en el sistema hay <strong>{formatoCantidad(base?.hoy ?? producto.stock)}</strong>
          </p>
        </div>
        <label className={etiqueta}>
          Existencia contada en bodega
          <input
            type="number"
            min="0"
            step="1"
            required
            autoFocus
            value={existencia}
            onChange={(e) => setExistencia(e.target.value)}
            className={input}
          />
          {diferencia !== null && (
            <span className={`font-normal ${diferencia === 0 ? "text-stone-500" : diferencia > 0 ? "text-green-700" : "text-red-600"}`}>
              {diferencia === 0
                ? "Es lo mismo que había en el sistema"
                : `Se ${diferencia > 0 ? "sumarán" : "restarán"} ${formatoCantidad(Math.abs(diferencia))}. Hoy quedará en ${formatoCantidad(quedara!)}.`}
            </span>
          )}
        </label>
        <label className={etiqueta}>
          Fecha del conteo
          <input type="date" required value={fecha} max={hoyLocal()} onChange={(e) => setFecha(e.target.value)} className={input} />
          {base && (
            <span className="font-normal text-stone-600">
              El {formatoDia(fecha)}, al {fecha.endsWith("-01") ? "empezar" : "terminar"} el día, había {formatoCantidad(base.existencia)} según el sistema.
              {fecha.endsWith("-01") && " Lo que cuentes será el inventario inicial del mes."}
            </span>
          )}
        </label>
        <label className={etiqueta}>
          Motivo
          <input value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={200} placeholder="Ej. Conteo de fin de mes, merma" className={input} />
        </label>
        {error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <div className="flex justify-end gap-3">
          <button type="button" onClick={onCerrar} className="rounded-md border border-stone-300 px-4 py-2 text-sm text-stone-700 hover:bg-stone-100">
            Cancelar
          </button>
          <button
            type="submit"
            disabled={guardando || diferencia === null || diferencia === 0}
            className="rounded-md bg-stone-800 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700 disabled:opacity-50"
          >
            {guardando ? "Guardando…" : "Ajustar"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
