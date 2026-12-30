"use client";

import { FormEvent, useEffect, useRef, useState, type ReactNode } from "react";
import { bancosApi, textoMovimientoBanco, type Banco, type HistorialBanco, type MovimientoBanco, type TipoMovimientoManual } from "@/lib/api";
import { formatoDia, formatoFecha, formatoQuetzales, hoyLocal } from "@/lib/formato";
import { reporteHistorialBanco } from "@/lib/reportes";
import { diasDelBanco, exportarResumenExcel, exportarResumenPdf, textoResumen, type DiaBanco } from "@/lib/resumen-banco";
import { CampoDinero } from "./campo-dinero";
import { ExportarBoton } from "./exportar-boton";

const input = "w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm focus:border-stone-500 focus:outline-none";
const etiqueta = "flex flex-col gap-1 text-xs font-medium text-stone-600";

const conSigno = (v: number) => `${v > 0 ? "+" : ""}${formatoQuetzales(v)}`;
const esManual = (m: MovimientoBanco) => m.tipo === "saldo" || m.tipo === "deposito" || m.tipo === "retiro";

/** Flecha verde si entró dinero, roja si salió; un signo igual cuando se anotó el saldo. */
function IconoMovimiento({ m }: { m: MovimientoBanco }) {
  const entra = m.tipo === "deposito" || m.tipo === "cobro";
  const color = m.anulado || m.tipo === "saldo" ? "bg-stone-100 text-stone-500" : entra ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700";
  return (
    <span aria-hidden className={`flex size-8 shrink-0 items-center justify-center rounded-full ${color}`}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="size-4">
        <path d={m.tipo === "saldo" ? "M6 9h12M6 15h12" : entra ? "M12 5v14M6 13l6 6 6-6" : "M12 19V5M6 11l6-6 6 6"} />
      </svg>
    </span>
  );
}

/** Historial de cambios del saldo de una cuenta, con lo que la hizo subir o bajar. */
export function BancoHistorial({
  banco,
  puedeRegistrar,
  puedeAnular,
  onCambio,
}: {
  banco: Banco;
  puedeRegistrar: boolean;
  puedeAnular: boolean;
  /** Se anotó o anuló algo: hay que volver a leer los saldos. */
  onCambio: () => void;
}) {
  const [desde, setDesde] = useState(() => `${hoyLocal().slice(0, 7)}-01`);
  const [hasta, setHasta] = useState("");
  const [datos, setDatos] = useState<HistorialBanco | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [vista, setVista] = useState<"dias" | "movimientos">("dias");
  const [dialogo, setDialogo] = useState<"movimiento" | null>(null);
  const [anulando, setAnulando] = useState<MovimientoBanco | null>(null);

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
  const dias = datos ? diasDelBanco(datos) : [];
  const textoFiltros = [desde && `Desde: ${formatoDia(desde)}`, hasta && `Hasta: ${formatoDia(hasta)}`].filter(Boolean) as string[];

  const vigentes = filas.filter((m) => !m.anulado && m.tipo !== "saldo" && m.saldo !== null && m.cambio !== null);
  const sumarCambios = (signo: 1 | -1) => vigentes.reduce((c, m) => c + (m.cambio! * signo > 0 ? Math.round(m.cambio! * 100) : 0), 0) / 100;
  const cifras = [
    { titulo: "Entró", valor: formatoQuetzales(sumarCambios(1)), color: "border-l-green-600", texto: "text-green-700" },
    { titulo: "Salió", valor: formatoQuetzales(Math.abs(sumarCambios(-1))), color: "border-l-red-500", texto: "text-red-700" },
  ];

  const botonAnular = (m: MovimientoBanco) =>
    puedeAnular &&
    esManual(m) &&
    !m.anulado && (
      <button type="button" onClick={() => setAnulando(m)} className="text-xs text-red-600 hover:underline">
        Anular
      </button>
    );
  const descripcion = (m: MovimientoBanco) => (
    <div className="min-w-0">
      <div className={`font-medium ${m.anulado ? "line-through" : ""}`}>{textoMovimientoBanco(m)}</div>
      {m.detalle && <div className="text-xs break-words text-stone-500">{m.detalle}</div>}
      {!!m.interes && <div className="text-xs text-stone-500">Incluye {formatoQuetzales(m.interes)} de interés</div>}
      {m.referencia && <div className="text-xs break-all text-stone-500">N.º {m.referencia}</div>}
      {m.anulado && <div className="text-xs text-red-600">Anulado{m.motivoAnulacion ? `: ${m.motivoAnulacion}` : ""}</div>}
      <div className="text-xs text-stone-500">
        {m.usuario ? `${m.usuario} · ` : ""}
        {formatoFecha(m.creadoEn)}
      </div>
    </div>
  );
  const cambio = (m: MovimientoBanco) => (
    <span className={`font-medium whitespace-nowrap tabular-nums ${m.anulado ? "line-through" : !m.cambio ? "text-stone-500" : m.cambio > 0 ? "text-green-700" : "text-red-700"}`}>
      {m.anulado ? formatoQuetzales(m.monto) : m.cambio === null ? "—" : conSigno(m.cambio)}
    </span>
  );
  const vacio = !datos ? (error ? "No se pudo leer el historial." : "Cargando…") : filas.length === 0 ? "No hay cambios en estas fechas." : null;

  return (
    <section aria-label={`Historial de ${banco.nombre}`} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">
          Historial de {banco.nombre} <span className="ml-1 font-mono text-sm font-normal text-stone-500">{banco.cuenta}</span>
        </h2>
        {puedeRegistrar && banco.activo && saldo !== null && (
          <button type="button" onClick={() => setDialogo("movimiento")} className="rounded-md bg-stone-800 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700">
            + Depósito o retiro
          </button>
        )}
      </div>

      {saldo === null && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {puedeRegistrar
            ? "Anota cuánto hay hoy en la cuenta con el botón «Poner el saldo». Desde ahí se lleva solo con los pagos de pedidos, los cobros y lo que registres."
            : "Todavía no se ha anotado cuánto hay en esta cuenta."}
        </p>
      )}

      <dl className="grid grid-cols-2 gap-3">
        {cifras.map((c) => (
          <div key={c.titulo} className={`rounded-xl border border-l-4 border-stone-200 bg-white px-4 py-3 shadow-sm ${c.color}`}>
            <dt className="text-xs text-stone-500">{c.titulo}{desde || hasta ? " en estas fechas" : ""}</dt>
            <dd className={`mt-0.5 text-lg font-semibold tabular-nums sm:text-xl ${c.texto}`}>{c.valor}</dd>
          </div>
        ))}
      </dl>

      <div className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-end gap-3 border-b border-stone-200 p-4">
          <div role="group" aria-label="Cómo se muestra" className="flex rounded-md bg-stone-100 p-1 max-sm:w-full">
            {(["dias", "movimientos"] as const).map((v) => (
              <button key={v} type="button" aria-pressed={vista === v} onClick={() => setVista(v)} className={`rounded px-3 py-1.5 text-sm max-sm:flex-1 ${vista === v ? "bg-white font-medium text-stone-900 shadow-sm" : "text-stone-600 hover:text-stone-900"}`}>
                {v === "dias" ? "Por día" : "Por movimiento"}
              </button>
            ))}
          </div>
          <label className={`${etiqueta} max-sm:w-[calc(50%-0.375rem)]`}>
            Desde
            <input type="date" value={desde} max={hasta || undefined} onChange={(e) => setDesde(e.target.value)} className={input} />
          </label>
          <label className={`${etiqueta} max-sm:w-[calc(50%-0.375rem)]`}>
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
              className="py-2 text-sm text-stone-600 underline hover:text-stone-900"
            >
              Ver todo
            </button>
          )}
          <div className="ml-auto">
            {vista === "dias" ? (
              <ExportarBoton key="dias" cantidad={dias.length} acciones={{ excel: () => exportarResumenExcel(datos!, textoFiltros), pdf: () => exportarResumenPdf(datos!, textoFiltros) }} />
            ) : (
              <ExportarBoton key="movimientos" cantidad={filas.length} reporte={() => reporteHistorialBanco(datos!, textoFiltros)} />
            )}
          </div>
        </div>

        {error && <p role="alert" className="border-b border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

        {vacio ? (
          <p className="px-4 py-8 text-center text-sm text-stone-500">{vacio}</p>
        ) : vista === "dias" ? (
          dias.length ? (
            [...dias].reverse().map((d) => <Dia key={d.fecha} dia={d} accion={botonAnular} />)
          ) : (
            <p className="px-4 py-8 text-center text-sm text-stone-500">En estas fechas solo hay movimientos anulados.</p>
          )
        ) : (
          <>
            <table className="hidden w-full text-left text-sm md:table">
              <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
                <tr>
                  <th className="px-4 py-3">Movimiento</th>
                  <th className="px-4 py-3">Fecha</th>
                  <th className="px-4 py-3 text-right">Cambio</th>
                  <th className="px-4 py-3 text-right">Saldo</th>
                  {puedeAnular && <th className="w-20 px-4 py-3"><span className="sr-only">Acciones</span></th>}
                </tr>
              </thead>
              <tbody>
                {filas.map((m) => (
                  <tr key={m.id} className={`border-b border-stone-100 last:border-0 ${m.anulado ? "text-stone-400" : "hover:bg-stone-50"}`}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <IconoMovimiento m={m} />
                        {descripcion(m)}
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">{formatoDia(m.fecha)}</td>
                    <td className="px-4 py-3 text-right">{cambio(m)}</td>
                    <td className={`px-4 py-3 text-right font-semibold whitespace-nowrap tabular-nums ${m.saldo !== null && m.saldo < 0 && !m.anulado ? "text-red-700" : ""}`}>
                      {m.saldo === null ? "—" : formatoQuetzales(m.saldo)}
                    </td>
                    {puedeAnular && <td className="px-4 py-3 text-right">{botonAnular(m)}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
            <ul className="divide-y divide-stone-100 text-sm md:hidden">
              {filas.map((m) => (
                <li key={m.id} className={`flex gap-3 px-4 py-3 ${m.anulado ? "text-stone-400" : ""}`}>
                  <IconoMovimiento m={m} />
                  <div className="min-w-0 flex-1">
                    {descripcion(m)}
                    <div className="mt-1">{botonAnular(m)}</div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div>{cambio(m)}</div>
                    <div className="text-xs whitespace-nowrap text-stone-500 tabular-nums">{m.saldo === null ? "—" : formatoQuetzales(m.saldo)}</div>
                    <div className="text-xs whitespace-nowrap text-stone-500">{formatoDia(m.fecha)}</div>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
        {datos && datos.saldoAnterior !== null && (
          <p className="flex justify-between gap-3 border-t border-stone-200 bg-stone-50 px-4 py-3 text-sm text-stone-600">
            <span>Saldo anterior al {formatoDia(desde)}</span>
            <span className="font-semibold whitespace-nowrap tabular-nums">{formatoQuetzales(datos.saldoAnterior)}</span>
          </p>
        )}
      </div>

      {dialogo && <MovimientoDialogo banco={banco} saldo={saldo} esSaldo={false} onCerrar={() => setDialogo(null)} onGuardado={guardado} />}
      {anulando && <AnularDialogo banco={banco} movimiento={anulando} onCerrar={() => setAnulando(null)} onAnulado={guardado} />}
    </section>
  );
}

/** Un día de la cuenta: con cuánto empezó, lo que entró, lo que salió y con cuánto cerró. */
function Dia({ dia, accion }: { dia: DiaBanco; accion: (m: MovimientoBanco) => ReactNode }) {
  const q = (v: number | null) => (v === null ? "Sin anotar" : formatoQuetzales(v));
  const grupos = [
    { titulo: "Entró", total: dia.entro, filas: dia.entradas, color: "text-green-700" },
    { titulo: "Salió", total: dia.salio, filas: dia.salidas, color: "text-orange-700" },
  ];
  return (
    <section aria-label={formatoDia(dia.fecha)} className="border-b border-stone-200 text-sm last:border-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 bg-stone-50 px-4 py-2.5">
        <h3 className="font-semibold">{formatoDia(dia.fecha)}</h3>
        <p className="text-stone-600">
          Saldo inicial <span className="ml-1 font-medium text-stone-900 tabular-nums">{q(dia.inicial)}</span>
        </p>
      </div>
      <ul className="divide-y divide-stone-100">
        {dia.saldos.map((m) => (
          <li key={m.id} className="flex items-start justify-between gap-3 px-4 py-2.5">
            <div>
              <div className="font-medium">Saldo anotado</div>
              {m.detalle && <div className="text-xs text-stone-500">{m.detalle}</div>}
              {accion(m)}
            </div>
            <span className="font-medium whitespace-nowrap tabular-nums">{formatoQuetzales(m.monto)}</span>
          </li>
        ))}
        {grupos.map((g) =>
          g.filas.map((m) => (
            <li key={m.id} className="flex items-start justify-between gap-3 px-4 py-2.5">
              <div className="min-w-0">
                <div className={`font-medium break-words ${g.color}`}>{textoResumen(m)}</div>
                <div className="flex flex-wrap gap-x-3 text-xs text-stone-500">
                  {m.referencia && <span className="break-all">N.º {m.referencia}</span>}
                  {m.saldo === null && <span>Antes de anotar el saldo: no cuenta</span>}
                  {accion(m)}
                </div>
              </div>
              <div className={`shrink-0 text-right whitespace-nowrap tabular-nums ${g.color}`}>
                <div className="font-medium">{formatoQuetzales(restar(m.monto, m.interes ?? 0))}</div>
                {!!m.interes && <div className="text-xs">Interés {formatoQuetzales(m.interes)}</div>}
              </div>
            </li>
          )),
        )}
      </ul>
      <dl className="flex flex-wrap items-baseline justify-end gap-x-6 gap-y-1 bg-green-50 px-4 py-2.5">
        {grupos.map(
          (g) =>
            g.total > 0 && (
              <div key={g.titulo} className="flex gap-2">
                <dt className="text-stone-600">{g.titulo}</dt>
                <dd className={`font-medium tabular-nums ${g.color}`}>{formatoQuetzales(g.total)}</dd>
              </div>
            ),
        )}
        <div className="flex gap-2">
          <dt className="font-semibold">Subtotal</dt>
          <dd className={`font-semibold tabular-nums ${dia.cierre !== null && dia.cierre < 0 ? "text-red-700" : ""}`}>{q(dia.cierre)}</dd>
        </div>
      </dl>
    </section>
  );
}

const restar = (a: number, b: number) => (Math.round(a * 100) - Math.round(b * 100)) / 100;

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
  const [documento, setDocumento] = useState("");
  /** Lo ya anotado en la cuenta, para proponer los nombres que se repiten. */
  const [anteriores, setAnteriores] = useState<MovimientoBanco[]>([]);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (esSaldo) return;
    // Solo son sugerencias: si no se pueden leer, se escribe a mano.
    bancosApi
      .historial(banco.id, {})
      .then((h) => setAnteriores(h.movimientos))
      .catch(() => {});
  }, [banco.id, esSaldo]);
  const sugerencias = [...new Set(anteriores.filter((m) => m.tipo === tipo && !m.anulado && m.detalle).map((m) => m.detalle!))].sort();

  const valor = Number(monto);
  const titulo = esSaldo ? (saldo === null ? "Poner el saldo" : "Corregir el saldo") : "Depósito o retiro";

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setGuardando(true);
    setError(null);
    try {
      await bancosApi.registrarMovimiento(banco.id, { tipo, fecha, monto: valor, concepto: concepto.trim() || undefined, documento: (!esSaldo && documento.trim()) || undefined });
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
            {esSaldo ? "Observaciones (opcional)" : tipo === "deposito" ? "Quién depositó o de qué es" : "A quién se pagó o de qué es"}
            <input list="conceptos-banco" autoComplete="off" required={!esSaldo} maxLength={200} value={concepto} onChange={(e) => setConcepto(e.target.value)} placeholder={esSaldo ? "Ej. Según el estado de cuenta" : tipo === "deposito" ? "Ej. Antonio" : "Ej. Pago de Hierro"} className={input} />
            <datalist id="conceptos-banco">
              {sugerencias.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </label>
          {!esSaldo && (
            <label className={`${etiqueta} sm:col-span-2`}>
              N.º de documento (opcional)
              <input maxLength={60} value={documento} onChange={(e) => setDocumento(e.target.value)} placeholder="Boleta, cheque o transferencia" className={input} />
            </label>
          )}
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
