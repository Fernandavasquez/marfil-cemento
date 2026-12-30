"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { notasEntradaApi, type NotaEntrada } from "@/lib/api";
import { diasGraciaPropuestos, vencimientoAbasto } from "@/lib/abasto";
import { formatoDia, formatoQuetzales, hoyLocal } from "@/lib/formato";

interface Props {
  nota: NotaEntrada;
  onCerrar: () => void;
  onGuardado: (nota: NotaEntrada) => void;
}

/** Formulario en ventana para marcar un pedido liberado como facturado. */
export function FacturarDialogo({ nota, onCerrar, onGuardado }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [numeroFactura, setNumeroFactura] = useState("");
  const [numeroSap, setNumeroSap] = useState("");
  const [fechaFactura, setFechaFactura] = useState(hoyLocal);
  const esAbasto = nota.formaPago === "abasto";
  const [dias, setDias] = useState(() => String(diasGraciaPropuestos(nota)));
  const [observaciones, setObservaciones] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const dialogo = ref.current;
    if (dialogo && !dialogo.open) dialogo.showModal();
  }, []);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setGuardando(true);
    try {
      const actualizada = await notasEntradaApi.facturar(nota.id, {
        numeroFactura: numeroFactura.trim(),
        numeroSap: numeroSap.trim() || undefined,
        fechaFactura,
        diasGracia: esAbasto ? Number(dias) : undefined,
        observaciones: observaciones.trim() || undefined,
      });
      onGuardado(actualizada);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al guardar la factura");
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
        if (!guardando) onCerrar();
      }}
      aria-labelledby="facturar-titulo"
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-xl border border-stone-200 bg-white p-0 text-stone-900 shadow-xl backdrop:bg-stone-900/50"
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-4 p-6">
        <div>
          <h2 id="facturar-titulo" className="text-lg font-semibold">
            Facturar el pedido <span className="font-mono">{nota.numeroPedido}</span>
          </h2>
          <p className="text-sm text-stone-500">
            {nota.proveedor} · total del pedido{" "}
            <strong className="text-stone-800">{formatoQuetzales(nota.total)}</strong>
          </p>
        </div>

        <ul className="rounded-lg border border-stone-200 bg-stone-50 px-4 py-2 text-sm">
          {nota.lineas.map((l) => (
            <li key={l.id} className="flex justify-between gap-3 py-1">
              <span>
                {l.cantidad.toLocaleString("es-GT")} · {l.producto.nombre}
              </span>
              <span className="tabular-nums text-stone-600">{formatoQuetzales(l.subtotal)}</span>
            </li>
          ))}
        </ul>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className={`${etiqueta} sm:col-span-2`}>
            Número de factura
            <input
              value={numeroFactura}
              onChange={(e) => setNumeroFactura(e.target.value)}
              required
              maxLength={60}
              autoFocus
              placeholder="Serie y número"
              className={`${input} font-mono`}
            />
          </label>
          <label className={etiqueta}>
            SAP (opcional)
            <input
              value={numeroSap}
              onChange={(e) => setNumeroSap(e.target.value)}
              maxLength={40}
              autoComplete="off"
              placeholder="Número SAP"
              className={`${input} font-mono`}
            />
          </label>
          <label className={etiqueta}>
            Fecha de la factura
            <input
              type="date"
              value={fechaFactura}
              onChange={(e) => setFechaFactura(e.target.value)}
              required
              max={hoyLocal()}
              className={input}
            />
          </label>
          {esAbasto && (
            <label className={etiqueta}>
              Días de gracia
              <input type="number" required min={0} max={365} step={1} value={dias} onChange={(e) => setDias(e.target.value)} className={input} />
            </label>
          )}
          {esAbasto && dias && fechaFactura && (
            <p className="self-end pb-2 text-sm text-stone-600">
              Vence el <strong className="text-stone-800">{formatoDia(vencimientoAbasto({ facturaFecha: fechaFactura, diasGracia: Number(dias) })!)}</strong>
            </p>
          )}
        </div>
        <label className={etiqueta}>
          Observaciones (opcional)
          <textarea
            value={observaciones}
            onChange={(e) => setObservaciones(e.target.value)}
            maxLength={300}
            rows={2}
            className={input}
          />
        </label>

        {error && (
          <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}

        <div className="mt-2 flex justify-end gap-3">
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
            className="rounded-md bg-stone-800 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700 disabled:opacity-50"
          >
            {guardando ? "Guardando…" : "Marcar como facturado"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
