"use client";

import { FormEvent, ReactNode, useCallback, useEffect, useRef, useState } from "react";

export type OpcionesConfirmar = {
  titulo: string;
  mensaje: ReactNode;
  /** Texto del botón principal, p. ej. "Eliminar". */
  confirmar?: string;
  /** Pinta el botón en rojo para acciones que no se pueden deshacer. */
  peligro?: boolean;
  /** Si se indica, hay que escribir este texto para poder confirmar. */
  escribir?: string;
};

type Pendiente = OpcionesConfirmar & { resolver: (ok: boolean) => void };

/**
 * Ventana de confirmación propia en lugar del confirm() del navegador.
 * Uso: const [confirmar, dialogo] = useConfirmar();
 *      if (!(await confirmar({ titulo, mensaje }))) return;
 *      …y renderizar {dialogo} en el componente.
 */
export function useConfirmar() {
  const [pendiente, setPendiente] = useState<Pendiente | null>(null);

  const confirmar = useCallback(
    (opciones: OpcionesConfirmar) =>
      new Promise<boolean>((resolver) => setPendiente({ ...opciones, resolver })),
    [],
  );

  const cerrar = useCallback(
    (ok: boolean) => {
      pendiente?.resolver(ok);
      setPendiente(null);
    },
    [pendiente],
  );

  const dialogo = pendiente ? <ConfirmarDialogo key={pendiente.titulo} opciones={pendiente} onCerrar={cerrar} /> : null;

  return [confirmar, dialogo] as const;
}

function ConfirmarDialogo({
  opciones,
  onCerrar,
}: {
  opciones: OpcionesConfirmar;
  onCerrar: (ok: boolean) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [texto, setTexto] = useState("");
  const coincide = !opciones.escribir || texto.trim() === opciones.escribir;

  useEffect(() => {
    const dialogo = ref.current;
    if (dialogo && !dialogo.open) dialogo.showModal();
  }, []);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (coincide) onCerrar(true);
  }

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onCerrar(false);
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCerrar(false);
      }}
      aria-labelledby="confirmar-titulo"
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-stone-200 bg-white p-0 text-stone-900 shadow-xl backdrop:bg-stone-900/50"
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-4 p-6">
        <h2 id="confirmar-titulo" className="text-lg font-semibold">
          {opciones.titulo}
        </h2>
        <div className="text-sm text-stone-600">{opciones.mensaje}</div>

        {opciones.escribir && (
          <label className="flex flex-col gap-1 text-xs font-medium text-stone-600">
            <span>
              Escribe <strong className="font-semibold text-stone-900">{opciones.escribir}</strong> para confirmar
            </span>
            <input
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              autoFocus
              autoComplete="off"
              className="w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm focus:border-stone-500 focus:outline-none"
            />
          </label>
        )}

        <div className="mt-2 flex justify-end gap-3">
          <button
            type="button"
            onClick={() => onCerrar(false)}
            autoFocus={!opciones.escribir}
            className="rounded-md border border-stone-300 px-4 py-2 text-sm text-stone-700 hover:bg-stone-100"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={!coincide}
            className={`rounded-md px-4 py-2 text-sm font-medium text-white disabled:opacity-40 ${
              opciones.peligro ? "bg-red-600 hover:bg-red-700" : "bg-stone-800 hover:bg-stone-700"
            }`}
          >
            {opciones.confirmar ?? "Confirmar"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
