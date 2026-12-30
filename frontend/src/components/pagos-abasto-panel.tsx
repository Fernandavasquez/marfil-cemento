"use client";

import { FormEvent, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { bancosApi, notasEntradaApi, type Banco, type NotaEntrada } from "@/lib/api";
import { DIAS_AVISO, diasRestantes, porVencimiento, textoProductos, textoRestantes, vencimientoAbasto } from "@/lib/abasto";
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
    { titulo: "Por pagar", ...grupo((d) => d !== null), color: "" },
    { titulo: "Vencido", ...grupo((d) => d !== null && d < 0), color: "text-red-700" },
    { titulo: `Vence en ${DIAS_AVISO} días o menos`, ...grupo((d) => d !== null && d >= 0 && d <= DIAS_AVISO), color: "text-amber-700" },
    { titulo: "Sin factura todavía", ...grupo((d) => d === null), color: "text-stone-500" },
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

  return (
    <div className="flex flex-col gap-6">
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tarjetas.map((t) => (
          <div key={t.titulo} className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
            <dt className="text-xs text-stone-500">{t.titulo}</dt>
            <dd className={`mt-1 text-lg font-semibold tabular-nums sm:text-xl ${t.n ? t.color : "text-stone-400"}`}>{formatoQuetzales(t.total)}</dd>
            <dd className="text-xs text-stone-500">
              {t.n} pedido{t.n === 1 ? "" : "s"}
            </dd>
          </div>
        ))}
      </dl>

      {exito && <p role="status" className="rounded-md border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">{exito}</p>}
      {error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      <div className="flex flex-wrap items-center gap-3">
        <div role="group" aria-label="Qué se muestra" className="flex rounded-md border border-stone-300 bg-white p-0.5">
          {(["pendientes", "pagados"] as const).map((v) => (
            <button key={v} type="button" aria-pressed={vista === v} onClick={() => setVista(v)} className={`rounded px-3 py-1.5 text-sm ${vista === v ? "bg-stone-800 font-medium text-white" : "text-stone-600 hover:bg-stone-100"}`}>
              {v === "pendientes" ? `Por pagar (${pendientes.length})` : `Pagados (${pagados.length})`}
            </button>
          ))}
        </div>
        <input type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} aria-label="Buscar" placeholder="Pedido, autorización o factura" className={`${input} sm:max-w-72`} />
        <div className="sm:ml-auto">
          <ExportarBoton cantidad={filas.length} reporte={() => reporteAbasto(filas, hoy, [vista === "pendientes" ? "Por pagar" : "Pagados", ...(q ? [`Búsqueda: ${busqueda.trim()}`] : [])])} />
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white shadow-sm">
        <table className="w-full min-w-[52rem] text-left text-sm">
          <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
            <tr>
              <th className="px-4 py-3">Autorización</th>
              <th className="px-4 py-3">Pedido</th>
              <th className="px-4 py-3">Factura</th>
              <th className="px-4 py-3 text-right">Monto</th>
              <th className="px-4 py-3">Vencimiento</th>
              <th className="px-4 py-3">{vista === "pendientes" ? "Días restantes" : "Pago"}</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {!notas ? (
              <tr>
                <td colSpan={7} className="px-4 py-6 text-center text-stone-500">{error ? "No se pudieron leer los pedidos." : "Cargando…"}</td>
              </tr>
            ) : filas.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-6 text-center text-stone-500">
                  {q ? "Nada coincide con lo escrito." : vista === "pendientes" ? "No hay abasto por pagar." : "Aún no hay pagos registrados."}
                </td>
              </tr>
            ) : (
              filas.map((n) => {
                const d = dias(n);
                const vence = vencimientoAbasto(n);
                return (
                  <tr key={n.id} className="border-b border-stone-100 align-top last:border-0">
                    <td className="px-4 py-3">
                      <div className="font-mono text-xs font-medium break-all">{n.autorizacion}</div>
                      <div className="text-xs text-stone-500">{formatoDia(n.fechaPedido)}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-mono">{n.numeroPedido}</div>
                      <div className="text-xs whitespace-pre-line text-stone-500">{textoProductos(n)}</div>
                    </td>
                    <td className="px-4 py-3">
                      {n.facturaFecha ? (
                        <>
                          <div className="font-mono break-all">{n.facturaNumero}</div>
                          <div className="text-xs text-stone-500">{formatoDia(n.facturaFecha)}</div>
                        </>
                      ) : (
                        <span className="text-stone-500">Falta la factura</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-medium whitespace-nowrap tabular-nums">{formatoQuetzales(n.total)}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {vence ? (
                        <>
                          <div>{formatoDia(vence)}</div>
                          <div className="text-xs text-stone-500">
                            {n.diasGracia} días de gracia
                            {puedePagar && !n.pagadoEn && (
                              <button type="button" onClick={() => setAccion({ tipo: "dias", nota: n })} className="ml-2 underline hover:text-stone-800">
                                Cambiar
                              </button>
                            )}
                          </div>
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {n.pagadoEn && n.pagoFecha ? (
                        <>
                          <div className="whitespace-nowrap">{formatoDia(n.pagoFecha)} · {n.pagoBanco?.nombre}</div>
                          {n.pagoInteres ? <div className="text-xs text-red-700">Interés {formatoQuetzales(n.pagoInteres)}</div> : null}
                          <div className="text-xs text-stone-500">{[n.pagoReferencia && `N.º ${n.pagoReferencia}`, n.pagadoPor?.nombre].filter(Boolean).join(" · ")}</div>
                        </>
                      ) : d === null ? (
                        "—"
                      ) : (
                        <span className={`rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${colorRestantes(d)}`}>{textoRestantes(d)}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {n.pagadoEn ? (
                        puedeQuitar && (
                          <button type="button" onClick={() => setAccion({ tipo: "quitar", nota: n })} className="text-xs text-red-600 hover:underline">
                            Quitar pago
                          </button>
                        )
                      ) : !puedePagar ? null : n.facturadoEn ? (
                        <button type="button" onClick={() => setAccion({ tipo: "pagar", nota: n })} className="rounded-md bg-green-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-green-800">
                          Registrar pago
                        </button>
                      ) : n.estado === "liberado" ? (
                        <button type="button" onClick={() => setAccion({ tipo: "facturar", nota: n })} className="rounded-md border border-stone-300 px-3 py-1.5 text-xs text-stone-700 hover:bg-stone-100">
                          Anotar factura
                        </button>
                      ) : (
                        <span className="text-xs text-stone-400">Por recoger</span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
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
  const [interes, setInteres] = useState("");
  const [referencia, setReferencia] = useState("");
  const [bancos, setBancos] = useState<Banco[]>([]);
  const [errorBancos, setErrorBancos] = useState<string | null>(null);

  useEffect(() => {
    bancosApi
      .listar()
      .then((b) => setBancos(b.filter((x) => x.activo)))
      .catch((e: Error) => setErrorBancos(e.message));
  }, []);

  const total = sumar([nota.total, Number(interes) || 0]);
  const banco = bancos.find((b) => b.id === bancoId);
  const queda = banco && banco.saldo !== null ? sumar([banco.saldo, -total]) : null;
  const vence = vencimientoAbasto(nota);
  const tarde = vence !== null && fecha > vence;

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
          Interés (si cobraron)
          <CampoDinero value={interes} onChange={setInteres} placeholder="0.00" className={input} />
        </label>
        <label className={etiqueta}>
          N.º de boleta o transferencia (opcional)
          <input maxLength={60} value={referencia} onChange={(e) => setReferencia(e.target.value)} className={input} />
        </label>
      </div>
      {errorBancos && <p role="alert" className="text-sm text-red-700">{errorBancos}</p>}
      {tarde && <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">Se paga después del vencimiento: revisa si cobraron interés.</p>}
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
