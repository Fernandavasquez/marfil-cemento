"use client";

import { FormEvent, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { bancosApi, notasEntradaApi, type Banco, type NotaEntrada } from "@/lib/api";
import { DIAS_AVISO, diasAtraso, diasRestantes, INTERES_ANUAL, interesAbasto, porVencimiento, textoProductos, textoRestantes, vencimientoAbasto } from "@/lib/abasto";
import { formatoDia, formatoQuetzales, hoyLocal } from "@/lib/formato";
import { reporteAbasto } from "@/lib/reportes";
import { CampoDinero } from "./campo-dinero";
import { ExportarBoton } from "./exportar-boton";
import { FacturarDialogo } from "./facturar-dialogo";
import { useUsuario } from "./sesion";

type Vista = "pendientes" | "pagados";

const sumar = (montos: number[]) => montos.reduce((c, m) => c + Math.round(m * 100), 0) / 100;
const input = "w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm focus:border-stone-500 focus:outline-none";
const etiqueta = "flex flex-col gap-1 text-xs font-medium text-stone-600";

const colorRestantes = (dias: number) =>
  dias < 0 ? "bg-red-100 text-red-800" : dias <= DIAS_AVISO ? "bg-amber-100 text-amber-900" : "bg-green-100 text-green-800";

export function PagosAbastoPanel() {
  const usuario = useUsuario();
  const puedePagar = usuario?.rol === "admin" || usuario?.rol === "secretaria";
  const puedeQuitar = usuario?.rol === "admin";

  const [notas, setNotas] = useState<NotaEntrada[] | null>(null);
  /** Se lee junto con los pedidos (no al construir la página): de ella salen los días restantes. */
  const [hoy, setHoy] = useState("");
  const [vista, setVista] = useState<Vista>("pendientes");
  const [busqueda, setBusqueda] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [exito, setExito] = useState<string | null>(null);
  const [accion, setAccion] = useState<{ tipo: "pagar" | "dias" | "quitar" | "facturar"; nota: NotaEntrada } | null>(null);

  const cargar = useCallback(
    () =>
      notasEntradaApi
        .listar({ formaPago: "abasto" })
        .then((d) => {
          setHoy(hoyLocal());
          setNotas(d);
          setError(null);
        })
        .catch((e: Error) => setError(e.message)),
    [],
  );
  useEffect(() => {
    void cargar();
  }, [cargar]);

  const pendientes = (notas ?? []).filter((n) => !n.pagadoEn).sort(porVencimiento);
  const pagados = (notas ?? []).filter((n) => n.pagadoEn).sort((a, b) => (b.pagoFecha ?? "").localeCompare(a.pagoFecha ?? ""));
  const dias = (n: NotaEntrada) => diasRestantes(n, hoy);
  const grupo = (cumple: (d: number | null) => boolean) => {
    const g = pendientes.filter((n) => cumple(dias(n)));
    return { n: g.length, total: sumar(g.map((x) => x.total)) };
  };
  const tarjetas = [
    { titulo: "Por pagar", ...grupo((d) => d !== null), color: "", borde: "border-l-stone-700" },
    { titulo: "Vencido", ...grupo((d) => d !== null && d < 0), color: "text-red-700", borde: "border-l-red-500" },
    { titulo: `Vence en ${DIAS_AVISO} días o menos`, ...grupo((d) => d !== null && d >= 0 && d <= DIAS_AVISO), color: "text-amber-700", borde: "border-l-amber-500" },
    { titulo: "Sin factura todavía", ...grupo((d) => d === null), color: "text-stone-700", borde: "border-l-sky-500" },
  ];

  const q = busqueda.trim().toLowerCase();
  const filas = (vista === "pendientes" ? pendientes : pagados).filter(
    (n) => !q || `${n.numeroPedido} ${n.autorizacion} ${n.facturaNumero ?? ""}`.toLowerCase().includes(q),
  );

  function listo(texto: string) {
    setAccion(null);
    setExito(texto);
    void cargar();
  }

  const vacio = !notas
    ? error
      ? "No se pudieron leer los pedidos."
      : "Cargando…"
    : filas.length === 0
      ? q
        ? "Nada coincide con lo escrito."
        : vista === "pendientes"
          ? "No hay abasto por pagar."
          : "Aún no hay pagos registrados."
      : null;

  /** Cuánto falta para el vencimiento, con una barra que se va llenando con los días usados. */
  const plazo = (n: NotaEntrada) => {
    const d = dias(n);
    if (d === null) return <span className="text-stone-500">Falta la factura</span>;
    const usado = d <= 0 || n.diasGracia === 0 ? 100 : Math.min(100, Math.max(0, ((n.diasGracia - d) / n.diasGracia) * 100));
    return (
      <div className="w-full min-w-36">
        <span className={`rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${colorRestantes(d)}`}>{d > 0 ? `Faltan ${textoRestantes(d)}`.replace("Faltan 1 ", "Falta 1 ") : textoRestantes(d)}</span>
        <div aria-hidden className="mt-2 h-1.5 overflow-hidden rounded-full bg-stone-100">
          <div className={`h-full rounded-full ${d < 0 ? "bg-red-500" : d <= DIAS_AVISO ? "bg-amber-500" : "bg-green-600"}`} style={{ width: `${usado}%` }} />
        </div>
        {d < 0 && <div className="mt-1.5 text-xs text-red-700">Interés a hoy: {formatoQuetzales(interesAbasto(n.total, -d))}</div>}
        <div className="mt-1.5 text-xs text-stone-500">
          {d < 0 ? "Venció" : "Vence"} el {formatoDia(vencimientoAbasto(n)!)} · {n.diasGracia} días
          {puedePagar && (
            <button type="button" onClick={() => setAccion({ tipo: "dias", nota: n })} aria-label={`Cambiar los días de gracia del pedido ${n.numeroPedido}`} className="ml-2 underline hover:text-stone-800">
              Cambiar
            </button>
          )}
        </div>
      </div>
    );
  };
  const pago = (n: NotaEntrada) => (
    <div>
      <div className="font-medium">{n.pagoFecha && formatoDia(n.pagoFecha)} · {n.pagoBanco?.nombre}</div>
      {n.pagoInteres ? <div className="text-xs text-red-700">Interés {formatoQuetzales(n.pagoInteres)}</div> : null}
      <div className="text-xs text-stone-500">{[n.pagoReferencia && `N.º ${n.pagoReferencia}`, n.pagadoPor?.nombre].filter(Boolean).join(" · ")}</div>
    </div>
  );
  const boton = (n: NotaEntrada) =>
    n.pagadoEn ? (
      puedeQuitar && (
        <button type="button" onClick={() => setAccion({ tipo: "quitar", nota: n })} className="text-xs text-red-600 hover:underline">
          Quitar pago
        </button>
      )
    ) : !puedePagar ? null : n.facturadoEn ? (
      <button type="button" onClick={() => setAccion({ tipo: "pagar", nota: n })} className="rounded-md bg-stone-800 px-3 py-2 text-sm font-medium whitespace-nowrap text-white hover:bg-stone-700">
        Registrar pago
      </button>
    ) : n.estado === "liberado" ? (
      <button type="button" onClick={() => setAccion({ tipo: "facturar", nota: n })} className="rounded-md border border-stone-300 px-3 py-2 text-sm whitespace-nowrap text-stone-700 hover:bg-stone-100">
        Anotar factura
      </button>
    ) : (
      <span className="text-xs text-stone-500">Por recoger</span>
    );
  const pedido = (n: NotaEntrada) => (
    <div className="min-w-0">
      <div className="font-medium whitespace-pre-line">{textoProductos(n)}</div>
      <div className="text-xs text-stone-500">
        Pedido <span className="font-mono">{n.numeroPedido}</span> · {formatoDia(n.fechaPedido)}
      </div>
      <div className="text-xs break-all text-stone-500">
        Autorización <span className="font-mono">{n.autorizacion}</span>
      </div>
    </div>
  );

  return (
    <div className="flex flex-col gap-6">
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tarjetas.map((t) => (
          <div key={t.titulo} className={`rounded-xl border border-l-4 border-stone-200 bg-white px-4 py-3 shadow-sm ${t.borde}`}>
            <dt className="text-xs text-stone-500">{t.titulo}</dt>
            <dd className={`mt-0.5 text-lg font-semibold tabular-nums sm:text-xl ${t.n ? t.color : "text-stone-400"}`}>{formatoQuetzales(t.total)}</dd>
            <dd className="text-xs text-stone-500">
              {t.n} pedido{t.n === 1 ? "" : "s"}
            </dd>
          </div>
        ))}
      </dl>

      {exito && <p role="status" className="rounded-md border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">{exito}</p>}
      {error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      <div className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center gap-3 border-b border-stone-200 p-4">
          <div role="group" aria-label="Qué se muestra" className="flex rounded-md bg-stone-100 p-1">
            {(["pendientes", "pagados"] as const).map((v) => (
              <button key={v} type="button" aria-pressed={vista === v} onClick={() => setVista(v)} className={`rounded px-3 py-1.5 text-sm ${vista === v ? "bg-white font-medium text-stone-900 shadow-sm" : "text-stone-600 hover:text-stone-900"}`}>
                {v === "pendientes" ? `Por pagar (${pendientes.length})` : `Pagados (${pagados.length})`}
              </button>
            ))}
          </div>
          <input type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} aria-label="Buscar" placeholder="Pedido, autorización o factura" className={`${input} sm:max-w-72`} />
          <div className="ml-auto">
            <ExportarBoton cantidad={filas.length} reporte={() => reporteAbasto(filas, hoy, [vista === "pendientes" ? "Por pagar" : "Pagados", ...(q ? [`Búsqueda: ${busqueda.trim()}`] : [])])} />
          </div>
        </div>

        {vacio ? (
          <p className="px-4 py-8 text-center text-sm text-stone-500">{vacio}</p>
        ) : (
          <>
            <table className="hidden w-full text-left text-sm lg:table">
              <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
                <tr>
                  <th className="px-4 py-3">Pedido</th>
                  <th className="px-4 py-3">Factura</th>
                  <th className="px-4 py-3 text-right">Monto</th>
                  <th className="px-4 py-3">{vista === "pendientes" ? "Vencimiento" : "Pago"}</th>
                  <th className="px-4 py-3"><span className="sr-only">Acciones</span></th>
                </tr>
              </thead>
              <tbody>
                {filas.map((n) => (
                  <tr key={n.id} className="border-b border-stone-100 last:border-0 hover:bg-stone-50">
                    <td className="px-4 py-4">{pedido(n)}</td>
                    <td className="px-4 py-4">
                      {n.facturaFecha ? (
                        <>
                          <div className="font-mono break-all">{n.facturaNumero}</div>
                          <div className="text-xs text-stone-500">{formatoDia(n.facturaFecha)}</div>
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-4 text-right text-base font-semibold whitespace-nowrap tabular-nums">{formatoQuetzales(n.total)}</td>
                    <td className="px-4 py-4">{n.pagadoEn ? pago(n) : plazo(n)}</td>
                    <td className="px-4 py-4 text-right">{boton(n)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ul className="divide-y divide-stone-200 text-sm lg:hidden">
              {filas.map((n) => (
                <li key={n.id} className="flex flex-col gap-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    {pedido(n)}
                    <div className="shrink-0 text-base font-semibold whitespace-nowrap tabular-nums">{formatoQuetzales(n.total)}</div>
                  </div>
                  {n.facturaFecha && (
                    <div className="text-xs text-stone-500">
                      Factura <span className="font-mono break-all">{n.facturaNumero}</span> · {formatoDia(n.facturaFecha)}
                    </div>
                  )}
                  {n.pagadoEn ? pago(n) : plazo(n)}
                  <div className="flex justify-end empty:hidden">{boton(n)}</div>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      {accion?.tipo === "pagar" && <PagarDialogo nota={accion.nota} onCerrar={() => setAccion(null)} onGuardado={() => listo(`Pago del pedido ${accion.nota.numeroPedido} registrado.`)} />}
      {accion?.tipo === "dias" && <DiasDialogo nota={accion.nota} onCerrar={() => setAccion(null)} onGuardado={() => listo(`Días de gracia del pedido ${accion.nota.numeroPedido} actualizados.`)} />}
      {accion?.tipo === "quitar" && <QuitarDialogo nota={accion.nota} onCerrar={() => setAccion(null)} onGuardado={() => listo(`Se quitó el pago del pedido ${accion.nota.numeroPedido}.`)} />}
      {accion?.tipo === "facturar" && <FacturarDialogo nota={accion.nota} onCerrar={() => setAccion(null)} onGuardado={() => listo(`Factura del pedido ${accion.nota.numeroPedido} anotada.`)} />}
    </div>
  );
}

/** Ventana con un formulario: título, campos, error y botones. */
function Formulario({ titulo, detalle, boton, peligro, disabled, onCerrar, enviar, children }: { titulo: string; detalle: ReactNode; boton: string; peligro?: boolean; disabled?: boolean; onCerrar: () => void; enviar: () => Promise<void>; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    d?.querySelector<HTMLInputElement>("[data-foco]")?.focus();
  }, []);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setGuardando(true);
    setError(null);
    try {
      await enviar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar");
      setGuardando(false);
    }
  }

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        if (!guardando) onCerrar();
      }}
      aria-label={titulo}
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-xl border border-stone-200 bg-white p-0 text-stone-900 shadow-xl backdrop:bg-stone-900/50"
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-4 p-6">
        <div>
          <h2 className="text-lg font-semibold">{titulo}</h2>
          <p className="text-sm text-stone-600">{detalle}</p>
        </div>
        {children}
        {error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <div className="flex justify-end gap-3">
          <button type="button" onClick={onCerrar} disabled={guardando} className="rounded-md border border-stone-300 px-4 py-2 text-sm text-stone-700 hover:bg-stone-100">
            Cancelar
          </button>
          <button type="submit" disabled={guardando || disabled} className={`rounded-md px-4 py-2 text-sm font-medium text-white disabled:opacity-50 ${peligro ? "bg-red-600 hover:bg-red-700" : "bg-stone-800 hover:bg-stone-700"}`}>
            {guardando ? "Guardando…" : boton}
          </button>
        </div>
      </form>
    </dialog>
  );
}

interface PropsDialogo {
  nota: NotaEntrada;
  onCerrar: () => void;
  onGuardado: () => void;
}

function PagarDialogo({ nota, onCerrar, onGuardado }: PropsDialogo) {
  const [fecha, setFecha] = useState(hoyLocal);
  const [bancoId, setBancoId] = useState(nota.bancoId ?? "");
  /** Lo que se escribió a mano; null mientras se usa el calculado. */
  const [escrito, setEscrito] = useState<string | null>(null);
  const [referencia, setReferencia] = useState("");
  const [bancos, setBancos] = useState<Banco[]>([]);
  const [errorBancos, setErrorBancos] = useState<string | null>(null);

  useEffect(() => {
    bancosApi
      .listar()
      .then((b) => setBancos(b.filter((x) => x.activo)))
      .catch((e: Error) => setErrorBancos(e.message));
  }, []);

  const atraso = diasAtraso(nota, fecha);
  const calculado = interesAbasto(nota.total, atraso);
  const interes = escrito ?? (calculado ? calculado.toFixed(2) : "");
  const total = sumar([nota.total, Number(interes) || 0]);
  const banco = bancos.find((b) => b.id === bancoId);
  const queda = banco && banco.saldo !== null ? sumar([banco.saldo, -total]) : null;
  const vence = vencimientoAbasto(nota);

  return (
    <Formulario
      titulo="Registrar pago de abasto"
      detalle={<>Pedido <span className="font-mono">{nota.numeroPedido}</span> · factura <span className="font-mono">{nota.facturaNumero}</span>{vence && <> · vence el {formatoDia(vence)}</>}</>}
      boton="Registrar pago"
      disabled={!banco}
      onCerrar={onCerrar}
      enviar={async () => {
        await notasEntradaApi.pagar(nota.id, { fecha, bancoId, interes: Number(interes) || undefined, referencia: referencia.trim() || undefined });
        onGuardado();
      }}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className={etiqueta}>
          Fecha de pago
          <input type="date" required value={fecha} min={nota.facturaFecha ?? undefined} max={hoyLocal()} onChange={(e) => setFecha(e.target.value)} className={input} />
        </label>
        <label className={etiqueta}>
          Banco
          <select required value={banco ? bancoId : ""} onChange={(e) => setBancoId(e.target.value)} className={input}>
            <option value="">Elige el banco</option>
            {bancos.map((b) => (
              <option key={b.id} value={b.id}>
                {b.nombre}
                {b.cuenta ? ` · ${b.cuenta}` : ""}
              </option>
            ))}
          </select>
        </label>
        <label className={etiqueta}>
          Interés (puedes corregirlo)
          <CampoDinero value={interes} onChange={setEscrito} placeholder="0.00" className={input} />
        </label>
        <label className={etiqueta}>
          N.º de boleta o transferencia (opcional)
          <input maxLength={60} value={referencia} onChange={(e) => setReferencia(e.target.value)} className={input} />
        </label>
      </div>
      {errorBancos && <p role="alert" className="text-sm text-red-700">{errorBancos}</p>}
      {atraso > 0 && (
        <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {atraso} día{atraso === 1 ? "" : "s"} de atraso al {INTERES_ANUAL}% anual: {formatoQuetzales(calculado)} de interés.
          {Number(interes) !== calculado && (
            <button type="button" onClick={() => setEscrito(null)} className="ml-2 underline">
              Usar este monto
            </button>
          )}
        </p>
      )}
      <dl className="flex flex-col gap-1 rounded-lg bg-stone-50 p-3 text-sm tabular-nums">
        <div className="flex justify-between gap-3">
          <dt className="text-stone-600">Sale del banco</dt>
          <dd className="font-semibold">{formatoQuetzales(total)}</dd>
        </div>
        {queda !== null && (
          <div className="flex justify-between gap-3">
            <dt className="text-stone-600">Saldo de {banco!.nombre} si pagas ahora</dt>
            <dd className={queda < 0 ? "font-semibold text-red-700" : ""}>{formatoQuetzales(queda)}</dd>
          </div>
        )}
      </dl>
    </Formulario>
  );
}

function DiasDialogo({ nota, onCerrar, onGuardado }: PropsDialogo) {
  const [dias, setDias] = useState(String(nota.diasGracia));
  const vence = dias && nota.facturaFecha ? vencimientoAbasto({ facturaFecha: nota.facturaFecha, diasGracia: Number(dias) }) : null;
  return (
    <Formulario
      titulo="Cambiar días de gracia"
      detalle={<>Pedido <span className="font-mono">{nota.numeroPedido}</span> · factura del {nota.facturaFecha && formatoDia(nota.facturaFecha)}</>}
      boton="Guardar"
      disabled={!dias}
      onCerrar={onCerrar}
      enviar={async () => {
        await notasEntradaApi.cambiarDiasGracia(nota.id, Number(dias));
        onGuardado();
      }}
    >
      <label className={etiqueta}>
        Días de gracia
        <input data-foco type="number" required min={0} max={365} step={1} value={dias} onChange={(e) => setDias(e.target.value)} className={input} />
      </label>
      {vence && <p className="text-sm text-stone-600">Vencerá el {formatoDia(vence)}.</p>}
    </Formulario>
  );
}

function QuitarDialogo({ nota, onCerrar, onGuardado }: PropsDialogo) {
  const [motivo, setMotivo] = useState("");
  return (
    <Formulario
      titulo="Quitar el pago"
      detalle={<>El pedido <span className="font-mono">{nota.numeroPedido}</span> vuelve a quedar por pagar y {formatoQuetzales(sumar([nota.total, nota.pagoInteres ?? 0]))} regresan al saldo de {nota.pagoBanco?.nombre ?? "su banco"}. El motivo queda en la bitácora.</>}
      boton="Quitar pago"
      peligro
      disabled={!motivo.trim()}
      onCerrar={onCerrar}
      enviar={async () => {
        await notasEntradaApi.anularPago(nota.id, motivo.trim());
        onGuardado();
      }}
    >
      <label className={etiqueta}>
        Motivo
        <input data-foco required maxLength={200} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej. Se registró en el pedido equivocado" className={input} />
      </label>
    </Formulario>
  );
}
