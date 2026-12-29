"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { notasEntradaApi, type NotaEntrada } from "@/lib/api";
import { formatoCantidad } from "@/lib/formato";

interface Props {
  nota: NotaEntrada;
  onCerrar: () => void;
  onLiberado: (nota: NotaEntrada) => void;
}

/** Valores ya usados, sin repetir y del más reciente al más antiguo. */
const usados = (notas: NotaEntrada[], campo: "piloto" | "placa" | "destino") => [
  ...new Set(notas.map((n) => n[campo]).filter((v): v is string => !!v)),
];

/** Ventana para liberar un pedido: pide quién lo recogió, en qué placa y a dónde va. */
export function LiberarDialogo({ nota, onCerrar, onLiberado }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [piloto, setPiloto] = useState("");
  const [placa, setPlaca] = useState("");
  const [destino, setDestino] = useState("");
  const [anteriores, setAnteriores] = useState<NotaEntrada[]>([]);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const dialogo = ref.current;
    if (dialogo && !dialogo.open) dialogo.showModal();
    // Solo para sugerir lo ya escrito antes; si falla, se escribe a mano.
    notasEntradaApi
      .listar({ estado: "liberado" })
      .then(setAnteriores)
      .catch(() => {});
  }, []);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setGuardando(true);
    try {
      onLiberado(await notasEntradaApi.liberar(nota.id, { piloto: piloto.trim(), placa: placa.trim(), destino: destino.trim() }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al liberar");
      setGuardando(false);
    }
  }

  const input =
    "w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-stone-500 focus:outline-none";
  const etiqueta = "flex flex-col gap-1 text-xs font-medium text-stone-600";

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        if (!guardando) onCerrar();
      }}
      aria-labelledby="liberar-titulo"
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-xl border border-stone-200 bg-white p-0 text-left whitespace-normal text-stone-900 shadow-xl backdrop:bg-stone-900/50"
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-4 p-6">
        <div>
          <h2 id="liberar-titulo" className="text-lg font-semibold">
            Liberar el pedido <span className="font-mono">{nota.numeroPedido}</span>
          </h2>
          <p className="text-sm text-stone-500">Se recoge en {nota.lugarEntrega}</p>
        </div>

        <ul className="rounded-lg border border-stone-200 bg-stone-50 px-4 py-2 text-sm">
          {nota.lineas.map((l) => (
            <li key={l.id} className="py-1">
              <strong>{formatoCantidad(l.cantidad)}</strong> {l.producto.nombre}
            </li>
          ))}
        </ul>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_10rem]">
          <label className={etiqueta}>
            Piloto que recogió
            <input
              value={piloto}
              onChange={(e) => setPiloto(e.target.value)}
              required
              maxLength={120}
              autoFocus
              autoComplete="off"
              list="liberar-pilotos"
              placeholder="Nombre y apellido"
              className={input}
            />
          </label>
          <label className={etiqueta}>
            Placa
            <input
              value={placa}
              onChange={(e) => setPlaca(e.target.value.toUpperCase())}
              required
              maxLength={20}
              autoComplete="off"
              list="liberar-placas"
              placeholder="C-123ABC"
              className={`${input} font-mono`}
            />
          </label>
        </div>
        <label className={etiqueta}>
          Destino
          <input
            value={destino}
            onChange={(e) => setDestino(e.target.value)}
            required
            maxLength={150}
            autoComplete="off"
            list="liberar-destinos"
            placeholder="A dónde lleva la materia prima"
            className={input}
          />
        </label>
        <Sugerencias id="liberar-pilotos" valores={usados(anteriores, "piloto")} />
        <Sugerencias id="liberar-placas" valores={usados(anteriores, "placa")} />
        <Sugerencias id="liberar-destinos" valores={usados(anteriores, "destino")} />

        <p className="text-sm text-stone-600">
          El pedido pasará a <strong>Liberados</strong> y esta materia prima se sumará a la existencia. No se puede deshacer.
        </p>

        {error && (
          <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={onCerrar}
            disabled={guardando}
            className="rounded-md border border-stone-300 px-4 py-2 text-sm text-stone-700 hover:bg-stone-100 disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={guardando}
            className="rounded-md bg-green-700 px-4 py-2 text-sm font-medium text-white hover:bg-green-600 disabled:opacity-50"
          >
            {guardando ? "Liberando…" : "Liberar pedido"}
          </button>
        </div>
      </form>
    </dialog>
  );
}

function Sugerencias({ id, valores }: { id: string; valores: string[] }) {
  return (
    <datalist id={id}>
      {valores.map((v) => (
        <option key={v} value={v} />
      ))}
    </datalist>
  );
}
