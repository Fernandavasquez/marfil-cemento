"use client";

import { FormEvent, useEffect, useRef, useState, type ReactNode } from "react";
import { bancosApi, textoMovimientoBanco, type Banco, type HistorialBanco, type MovimientoBanco, type TipoMovimientoManual } from "@/lib/api";
import { formatoDia, formatoFecha, formatoQuetzales, hoyLocal } from "@/lib/formato";
import { reporteHistorialBanco } from "@/lib/reportes";
import { CampoDinero } from "./campo-dinero";
import { ExportarBoton } from "./exportar-boton";

const input = "w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm focus:border-stone-500 focus:outline-none";
const etiqueta = "flex flex-col gap-1 text-xs font-medium text-stone-600";

const conSigno = (v: number) => `${v > 0 ? "+" : ""}${formatoQuetzales(v)}`;
const esManual = (m: MovimientoBanco) => m.tipo === "saldo" || m.tipo === "deposito" || m.tipo === "retiro";

/** Historial de cambios del saldo de una cuenta, con lo que la hizo subir o bajar. */
export function BancoHistorial({
  banco,
  puedeRegistrar,
  puedeAnular,
  onCambio,
  onCerrar,
}: {
  banco: Banco;
  puedeRegistrar: boolean;
  puedeAnular: boolean;
  /** Se anotó o anuló algo: hay que volver a leer los saldos. */
  onCambio: () => void;
  onCerrar: () => void;
}) {
  const [desde, setDesde] = useState(() => `${hoyLocal().slice(0, 7)}-01`);
  const [hasta, setHasta] = useState("");
  const [datos, setDatos] = useState<HistorialBanco | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [dialogo, setDialogo] = useState<"saldo" | "movimiento" | null>(null);
  const [anulando, setAnulando] = useState<MovimientoBanco | null>(null);
  const seccion = useRef<HTMLElement>(null);

  useEffect(() => {
    seccion.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  useEffect(() => {
    let activo = true;
    bancosApi
      .historial(banco.id, { desde, hasta })
      .then((d) => {
        if (!activo) return;
        setDatos(d);
        setError(null);
      })
      .catch((e: Error) => {
        if (activo) setError(e.message);
      });
    return () => {
      activo = false;
    };
  }, [banco.id, desde, hasta, version]);

  function guardado() {
    setDialogo(null);
    setAnulando(null);
    setVersion((v) => v + 1);
    onCambio();
  }

  const saldo = datos ? datos.banco.saldo : banco.saldo;
  const filas = datos ? [...datos.movimientos].reverse() : [];

  return (
    <section ref={seccion} aria-label={`Historial de ${banco.nombre}`} className="flex scroll-mt-20 flex-col gap-4 rounded-xl border border-stone-200 bg-white p-4 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold">{banco.nombre}</h2>
          <p className="font-mono text-sm text-stone-500">{banco.cuenta}</p>
        </div>
        <div className="sm:text-right">
          <p className="text-xs text-stone-500">Saldo actual</p>
          <p className={`text-2xl font-semibold tabular-nums ${saldo !== null && saldo < 0 ? "text-red-700" : ""}`}>{saldo === null ? "Sin anotar" : formatoQuetzales(saldo)}</p>
        </div>
      </div>

      {saldo === null && (
        <p className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {puedeRegistrar
            ? "Anota cuánto hay hoy en la cuenta con el botón «Poner el saldo». Desde ahí se lleva solo con los pagos de pedidos, los cobros y lo que registres."
            : "Todavía no se ha anotado cuánto hay en esta cuenta."}
        </p>
      )}

      <div className="flex flex-wrap items-end gap-3">
        <label className={etiqueta}>
          Desde
          <input type="date" value={desde} max={hasta || undefined} onChange={(e) => setDesde(e.target.value)} className={input} />
        </label>
        <label className={etiqueta}>
          Hasta
          <input type="date" value={hasta} min={desde || undefined} onChange={(e) => setHasta(e.target.value)} className={input} />
        </label>
        {(desde || hasta) && (
          <button
            type="button"
            onClick={() => {
              setDesde("");
              setHasta("");
            }}
            className="py-2 text-xs text-stone-500 underline hover:text-stone-800"
          >
            Ver todo
          </button>
        )}
        <div className="flex flex-wrap gap-2 sm:ml-auto">
          {puedeRegistrar && banco.activo && (
            <>
              <button type="button" onClick={() => setDialogo("movimiento")} disabled={saldo === null} className="rounded-md bg-stone-800 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700 disabled:opacity-50">
                Depósito o retiro
              </button>
              <button
                type="button"
                onClick={() => setDialogo("saldo")}
                className={saldo === null ? "rounded-md bg-stone-800 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700" : "rounded-md border border-stone-300 px-4 py-2 text-sm text-stone-700 hover:bg-stone-100"}
              >
                {saldo === null ? "Poner el saldo" : "Corregir el saldo"}
              </button>
            </>
          )}
          <ExportarBoton
            cantidad={filas.length}
            reporte={() => reporteHistorialBanco(datos!, [desde && `Desde: ${formatoDia(desde)}`, hasta && `Hasta: ${formatoDia(hasta)}`].filter(Boolean) as string[])}
          />
          <button type="button" onClick={onCerrar} className="rounded-md border border-stone-300 px-4 py-2 text-sm text-stone-700 hover:bg-stone-100">
            Cerrar
          </button>
        </div>
      </div>

      {error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      <div className="overflow-x-auto rounded-lg border border-stone-200">
        <table className="w-full min-w-[40rem] text-left text-sm">
          <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
            <tr>
              <th className="px-4 py-3">Fecha</th>
              <th className="px-4 py-3">Movimiento</th>
              <th className="px-4 py-3 text-right">Cambio</th>
              <th className="px-4 py-3 text-right">Saldo</th>
              {puedeAnular && <th className="px-4 py-3" />}
            </tr>
          </thead>
          <tbody>
            {!datos ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-stone-500">{error ? "No se pudo leer el historial." : "Cargando…"}</td>
              </tr>
            ) : filas.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-stone-500">No hay cambios en estas fechas.</td>
              </tr>
            ) : (
              filas.map((m) => (
                <tr key={m.id} className={`border-b border-stone-100 last:border-0 ${m.anulado ? "text-stone-400" : ""}`}>
                  <td className="px-4 py-3 align-top whitespace-nowrap">{formatoDia(m.fecha)}</td>
                  <td className="px-4 py-3">
                    <div className={`font-medium ${m.anulado ? "line-through" : ""}`}>{textoMovimientoBanco(m)}</div>
                    {m.detalle && <div className="text-xs text-stone-500">{m.detalle}</div>}
                    {m.anulado && <div className="text-xs text-red-600">Anulado{m.motivoAnulacion ? `: ${m.motivoAnulacion}` : ""}</div>}
                    <div className="text-xs text-stone-400">
                      {m.usuario ? `${m.usuario} · ` : ""}
                      {formatoFecha(m.creadoEn)}
                    </div>
                  </td>
                  <td className={`px-4 py-3 text-right align-top whitespace-nowrap tabular-nums ${m.anulado ? "line-through" : m.cambio === null || m.cambio === 0 ? "text-stone-500" : m.cambio > 0 ? "text-green-700" : "text-red-700"}`}>
                    {m.anulado ? formatoQuetzales(m.monto) : m.cambio === null ? "—" : conSigno(m.cambio)}
                  </td>
                  <td className={`px-4 py-3 text-right align-top font-medium whitespace-nowrap tabular-nums ${m.saldo !== null && m.saldo < 0 && !m.anulado ? "text-red-700" : ""}`}>
                    {m.saldo === null ? "—" : formatoQuetzales(m.saldo)}
                  </td>
                  {puedeAnular && (
                    <td className="px-4 py-3 text-right align-top">
                      {esManual(m) && !m.anulado && (
                        <button type="button" onClick={() => setAnulando(m)} className="text-xs text-red-600 hover:underline">
                          Anular
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))
            )}
            {datos && datos.saldoAnterior !== null && (
              <tr className="border-t border-stone-200 bg-stone-50 text-stone-600">
                <td colSpan={3} className="px-4 py-3">Saldo anterior al {formatoDia(desde)}</td>
                <td className="px-4 py-3 text-right font-medium whitespace-nowrap tabular-nums">{formatoQuetzales(datos.saldoAnterior)}</td>
                {puedeAnular && <td />}
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {dialogo && <MovimientoDialogo banco={banco} saldo={saldo} esSaldo={dialogo === "saldo"} onCerrar={() => setDialogo(null)} onGuardado={guardado} />}
      {anulando && <AnularDialogo banco={banco} movimiento={anulando} onCerrar={() => setAnulando(null)} onAnulado={guardado} />}
    </section>
  );
}

function Dialogo({ titulo, onCerrar, children }: { titulo: string; onCerrar: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    // El navegador enfoca el primer campo; interesa el que hay que escribir.
    d?.querySelector<HTMLInputElement>("[data-foco]")?.focus();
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
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-stone-200 bg-white p-0 text-stone-900 shadow-xl backdrop:bg-stone-900/50"
    >
      {children}
    </dialog>
  );
}

function Botones({ onCerrar, disabled, texto, peligro }: { onCerrar: () => void; disabled: boolean; texto: string; peligro?: boolean }) {
  return (
    <div className="flex justify-end gap-3">
      <button type="button" onClick={onCerrar} className="rounded-md border border-stone-300 px-4 py-2 text-sm text-stone-700 hover:bg-stone-100">
        Cancelar
      </button>
      <button type="submit" disabled={disabled} className={`rounded-md px-4 py-2 text-sm font-medium text-white disabled:opacity-50 ${peligro ? "bg-red-600 hover:bg-red-700" : "bg-stone-800 hover:bg-stone-700"}`}>
        {texto}
      </button>
    </div>
  );
}

/** Pone el saldo real de la cuenta, o anota un depósito o un retiro. */
export function MovimientoDialogo({ banco, saldo, esSaldo, onCerrar, onGuardado }: { banco: Banco; saldo: number | null; esSaldo: boolean; onCerrar: () => void; onGuardado: () => void }) {
  const [tipo, setTipo] = useState<TipoMovimientoManual>(esSaldo ? "saldo" : "deposito");
  const [fecha, setFecha] = useState(hoyLocal);
  const [monto, setMonto] = useState("");
  const [concepto, setConcepto] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const valor = Number(monto);
  const titulo = esSaldo ? (saldo === null ? "Poner el saldo" : "Corregir el saldo") : "Depósito o retiro";

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setGuardando(true);
    setError(null);
    try {
      await bancosApi.registrarMovimiento(banco.id, { tipo, fecha, monto: valor, concepto: concepto.trim() || undefined });
      onGuardado();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar");
      setGuardando(false);
    }
  }

  return (
    <Dialogo titulo={titulo} onCerrar={onCerrar}>
      <form onSubmit={onSubmit} className="flex flex-col gap-4 p-6">
        <div>
          <h2 className="text-lg font-semibold">{titulo}</h2>
          <p className="text-sm text-stone-600">
            {banco.nombre} · <span className="font-mono">{banco.cuenta}</span>
            {saldo !== null && <> · Saldo {formatoQuetzales(saldo)}</>}
          </p>
        </div>
        {!esSaldo && (
          <div role="radiogroup" aria-label="Qué se registra" className="grid grid-cols-2 gap-2">
            {(["deposito", "retiro"] as const).map((t) => (
              <label
                key={t}
                className={`flex cursor-pointer items-center justify-center rounded-md border px-3 py-2 text-sm has-focus-visible:ring-2 has-focus-visible:ring-stone-400 ${tipo === t ? "border-stone-800 bg-stone-800 font-medium text-white" : "border-stone-300 bg-white text-stone-700 hover:bg-stone-50"}`}
              >
                <input type="radio" name="tipo" checked={tipo === t} onChange={() => setTipo(t)} className="sr-only" />
                {t === "deposito" ? "Depósito (entra)" : "Retiro (sale)"}
              </label>
            ))}
          </div>
        )}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className={etiqueta}>
            Fecha
            <input type="date" required value={fecha} max={hoyLocal()} onChange={(e) => setFecha(e.target.value)} className={input} />
          </label>
          <label className={etiqueta}>
            {esSaldo ? "Cuánto hay en la cuenta" : "Monto"}
            <CampoDinero required data-foco value={monto} onChange={setMonto} className={input} />
          </label>
          <label className={`${etiqueta} sm:col-span-2`}>
            {esSaldo ? "Observaciones (opcional)" : "De qué es"}
            <input required={!esSaldo} maxLength={200} value={concepto} onChange={(e) => setConcepto(e.target.value)} placeholder={esSaldo ? "Ej. Según el estado de cuenta" : tipo === "deposito" ? "Ej. Efectivo de las ventas" : "Ej. Comisión del banco"} className={input} />
          </label>
        </div>
        <p className="text-xs text-stone-500">
          {esSaldo
            ? "Escribe lo que dice el banco. Los pagos y cobros registrados hasta ahora ya cuentan como incluidos; los siguientes lo irán cambiando."
            : "Los pagos de abasto, los pedidos por nota de crédito y los cobros por depósito o transferencia entran solos: no los anotes aquí."}
        </p>
        {error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <Botones onCerrar={onCerrar} disabled={guardando || !monto || (!esSaldo && (valor <= 0 || !concepto.trim()))} texto={guardando ? "Guardando…" : "Guardar"} />
      </form>
    </Dialogo>
  );
}

function AnularDialogo({ banco, movimiento, onCerrar, onAnulado }: { banco: Banco; movimiento: MovimientoBanco; onCerrar: () => void; onAnulado: () => void }) {
  const [motivo, setMotivo] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setGuardando(true);
    try {
      await bancosApi.anularMovimiento(banco.id, movimiento.id, motivo.trim());
      onAnulado();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al anular");
      setGuardando(false);
    }
  }

  return (
    <Dialogo titulo="Anular movimiento" onCerrar={onCerrar}>
      <form onSubmit={onSubmit} className="flex flex-col gap-4 p-6">
        <div>
          <h2 className="text-lg font-semibold">Anular: {textoMovimientoBanco(movimiento)}</h2>
          <p className="text-sm text-stone-600">
            {formatoQuetzales(movimiento.monto)} del {formatoDia(movimiento.fecha)}. Se conserva en el historial, pero deja de contar en el saldo. No se puede deshacer.
          </p>
        </div>
        <label className={etiqueta}>
          Motivo
          <input required data-foco maxLength={200} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej. Se anotó dos veces" className={input} />
        </label>
        {error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <Botones onCerrar={onCerrar} disabled={guardando || !motivo.trim()} texto={guardando ? "Anulando…" : "Anular"} peligro />
      </form>
    </Dialogo>
  );
}
