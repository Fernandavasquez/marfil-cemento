"use client";

import { FormEvent, useEffect, useRef, useState, type ReactNode } from "react";
import { bancosApi, cobrosApi, type Banco, type Cobro, type FormaCobro, type TipoDocumento } from "@/lib/api";
import { clienteCobro, documentoCobro, FORMAS_COBRO, pideBanco, textoForma } from "@/lib/cobros";
import { formatoDia, formatoFactura, formatoQuetzales, hoyLocal } from "@/lib/formato";
import { CampoDinero } from "./campo-dinero";

/** Lo que el diálogo necesita saber de la factura, o de la salida sin factura. */
export interface FacturaACobrar {
  id: string;
  tipo: TipoDocumento;
  serie: string;
  numero: string;
  fecha: string;
  total: number;
  pagado: number;
  saldo: number;
  clienteNombre: string;
}

function Dialogo({ titulo, onCerrar, children }: { titulo: string; onCerrar: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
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
      aria-label={titulo}
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-xl border border-stone-200 bg-white p-0 text-stone-900 shadow-xl backdrop:bg-stone-900/50"
    >
      {children}
    </dialog>
  );
}

const input = "w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm focus:border-stone-500 focus:outline-none";
const etiqueta = "flex flex-col gap-1 text-xs font-medium text-stone-600";

/** Registra un pago completo o un abono a la factura o a la salida sin factura. */
export function RegistrarCobroDialogo({
  factura,
  onCerrar,
  onGuardado,
}: {
  factura: FacturaACobrar;
  onCerrar: () => void;
  onGuardado: (c: Cobro) => void;
}) {
  const [fecha, setFecha] = useState(hoyLocal);
  const [monto, setMonto] = useState(String(factura.saldo));
  const [forma, setForma] = useState<FormaCobro>("efectivo");
  const [bancoId, setBancoId] = useState("");
  const [referencia, setReferencia] = useState("");
  const [observaciones, setObservaciones] = useState("");
  const [bancos, setBancos] = useState<Banco[]>([]);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    bancosApi
      .listar()
      .then((b) => setBancos(b.filter((x) => x.activo)))
      .catch(() => setBancos([]));
  }, []);

  const valor = Number(monto);
  const quedaria = Math.round((factura.saldo - (Number.isFinite(valor) ? valor : 0)) * 100) / 100;
  const excede = quedaria < 0;
  const falta = !monto || valor <= 0 || (pideBanco(forma) && !bancoId);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setGuardando(true);
    setError(null);
    try {
      onGuardado(
        await cobrosApi.crear({
          ...(factura.tipo === "salida" ? { salidaId: factura.id } : { facturaId: factura.id }),
          fecha,
          monto: valor,
          forma,
          bancoId: pideBanco(forma) ? bancoId : undefined,
          referencia: referencia.trim() || undefined,
          observaciones: observaciones.trim() || undefined,
        }),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo registrar el cobro");
      setGuardando(false);
    }
  }

  return (
    <Dialogo titulo={`Registrar cobro de la ${factura.tipo} ${formatoFactura(factura)}`} onCerrar={onCerrar}>
      <form onSubmit={onSubmit} className="flex flex-col gap-4 p-6">
        <div>
          <h2 className="text-lg font-semibold">Registrar cobro</h2>
          <p className="text-sm text-stone-600">
            {factura.tipo === "salida" ? "Salida sin factura" : "Factura"} <span className="font-mono">{formatoFactura(factura)}</span> del {formatoDia(factura.fecha)} · {factura.clienteNombre}
          </p>
        </div>

        <dl className="grid grid-cols-3 gap-2 rounded-lg bg-stone-50 p-3 text-center text-sm tabular-nums">
          <div>
            <dt className="text-xs text-stone-500">Total</dt>
            <dd className="font-medium">{formatoQuetzales(factura.total)}</dd>
          </div>
          <div>
            <dt className="text-xs text-stone-500">Ya pagado</dt>
            <dd className="font-medium">{formatoQuetzales(factura.pagado)}</dd>
          </div>
          <div>
            <dt className="text-xs text-stone-500">Saldo</dt>
            <dd className="font-semibold text-red-700">{formatoQuetzales(factura.saldo)}</dd>
          </div>
        </dl>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className={etiqueta}>
            Fecha del pago
            <input type="date" required value={fecha} min={factura.fecha} max={hoyLocal()} onChange={(e) => setFecha(e.target.value)} className={input} />
          </label>
          <label className={etiqueta}>
            <span className="flex justify-between">
              Monto (Q)
              <button type="button" onClick={() => setMonto(String(factura.saldo))} className="font-normal text-stone-500 underline hover:text-stone-800">
                Todo el saldo
              </button>
            </span>
            <CampoDinero required autoFocus value={monto} onChange={setMonto} aria-invalid={excede} className={`${input} text-right tabular-nums ${excede ? "border-red-400" : ""}`} />
          </label>
          <label className={etiqueta}>
            Forma de pago
            <select value={forma} onChange={(e) => setForma(e.target.value as FormaCobro)} className={input}>
              {FORMAS_COBRO.map((f) => (
                <option key={f.valor} value={f.valor}>
                  {f.texto}
                </option>
              ))}
            </select>
          </label>
          {pideBanco(forma) ? (
            <label className={etiqueta}>
              Banco donde entró
              <select required value={bancoId} onChange={(e) => setBancoId(e.target.value)} className={input}>
                <option value="">Elige el banco</option>
                {bancos.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.nombre}
                    {b.cuenta ? ` · ${b.cuenta}` : ""}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <div className="hidden sm:block" />
          )}
          {forma !== "efectivo" && (
            <label className={`${etiqueta} sm:col-span-2`}>
              {forma === "cheque" ? "Número de cheque" : "Número de boleta o de transferencia"}
              <input maxLength={60} value={referencia} onChange={(e) => setReferencia(e.target.value)} className={input} />
            </label>
          )}
          <label className={`${etiqueta} sm:col-span-2`}>
            Observaciones (opcional)
            <input maxLength={300} value={observaciones} onChange={(e) => setObservaciones(e.target.value)} className={input} />
          </label>
        </div>

        <p className={`text-sm ${excede ? "text-red-700" : "text-stone-600"}`}>
          {excede
            ? `El monto pasa del saldo por ${formatoQuetzales(-quedaria)}.`
            : quedaria === 0
              ? `Con este pago la ${factura.tipo} queda pagada.`
              : `Es un abono: quedará un saldo de ${formatoQuetzales(quedaria)}.`}
        </p>
        {error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

        <div className="flex justify-end gap-3">
          <button type="button" onClick={onCerrar} className="rounded-md border border-stone-300 px-4 py-2 text-sm text-stone-700 hover:bg-stone-100">
            Cancelar
          </button>
          <button
            type="submit"
            disabled={guardando || falta || excede}
            className="rounded-md bg-stone-800 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700 disabled:opacity-50"
          >
            {guardando ? "Guardando…" : "Registrar cobro"}
          </button>
        </div>
      </form>
    </Dialogo>
  );
}

/** Pide el motivo antes de anular un cobro. El saldo vuelve a subir. */
export function AnularCobroDialogo({ cobro, onCerrar, onAnulado }: { cobro: Cobro; onCerrar: () => void; onAnulado: (c: Cobro) => void }) {
  const [motivo, setMotivo] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setGuardando(true);
    try {
      onAnulado(await cobrosApi.anular(cobro.id, motivo.trim()));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al anular");
      setGuardando(false);
    }
  }

  return (
    <Dialogo titulo="Anular cobro" onCerrar={onCerrar}>
      <form onSubmit={onSubmit} className="flex flex-col gap-4 p-6">
        <div>
          <h2 className="text-lg font-semibold">Anular el cobro de {formatoQuetzales(cobro.monto)}</h2>
          <p className="text-sm text-stone-600">
            {clienteCobro(cobro)} · {cobro.salida ? "salida" : "factura"} <span className="font-mono">{documentoCobro(cobro)}</span> · {textoForma(cobro.forma)} del {formatoDia(cobro.fecha)}. El saldo vuelve a subir. No se puede deshacer.
          </p>
        </div>
        <label className={etiqueta}>
          Motivo
          <input required autoFocus maxLength={200} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej. El cheque fue rechazado" className={input} />
        </label>
        {error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <div className="flex justify-end gap-3">
          <button type="button" onClick={onCerrar} className="rounded-md border border-stone-300 px-4 py-2 text-sm text-stone-700 hover:bg-stone-100">
            Cancelar
          </button>
          <button type="submit" disabled={guardando || !motivo.trim()} className="rounded-md bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50">
            {guardando ? "Anulando…" : "Anular cobro"}
          </button>
        </div>
      </form>
    </Dialogo>
  );
}
