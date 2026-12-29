"use client";

import { Fragment, useEffect, useState } from "react";
import { clientesApi, cobrosApi, type Cliente, type Cobro, type CuentaCliente, type CuentasPorCobrar, type EstadoCobro } from "@/lib/api";
import { clienteCobro, COLOR_TRAMO, documentoCobro, textoDocumentoCobro, TRAMOS, textoForma } from "@/lib/cobros";
import type { Reporte } from "@/lib/exportar";
import { formatoDia, formatoFactura, formatoNit, formatoQuetzales, hoyLocal } from "@/lib/formato";
import { AnularCobroDialogo, RegistrarCobroDialogo, type FacturaACobrar } from "./cobro-dialogo";
import { ComboBuscar } from "./combo-buscar";
import { EstadoCuentaVista } from "./estado-cuenta-vista";
import { ExportarBoton } from "./exportar-boton";
import { useUsuario } from "./sesion";

const sumar = (montos: number[]) => montos.reduce((c, m) => c + Math.round(m * 100), 0) / 100;
const primeroDelMes = () => `${hoyLocal().slice(0, 8)}01`;
const primeroDelAnio = () => `${hoyLocal().slice(0, 4)}-01-01`;

/** Se arma solo en el navegador, con la sesión cargada: las fechas toman el día de hoy. */
export function CobrosPanel() {
  const usuario = useUsuario();
  if (!usuario) return <p className="text-sm text-stone-500">Cargando…</p>;
  return <Contenido />;
}

function Contenido() {
  const usuario = useUsuario();
  const puedeCobrar = usuario?.rol === "admin" || usuario?.rol === "secretaria" || usuario?.rol === "caja";
  const puedeAnular = usuario?.rol === "admin";

  const [corte, setCorte] = useState(hoyLocal);
  const [cuentas, setCuentas] = useState<CuentasPorCobrar | null>(null);
  const [abiertos, setAbiertos] = useState<Set<string>>(new Set());
  const [clientes, setClientes] = useState<Cliente[]>([]);

  const [desde, setDesde] = useState(primeroDelMes);
  const [hasta, setHasta] = useState(hoyLocal);
  const [clienteId, setClienteId] = useState("");
  const [estado, setEstado] = useState<EstadoCobro | "">("");
  const [cobros, setCobros] = useState<Cobro[] | null>(null);

  // Estado de cuenta
  const [ecCliente, setEcCliente] = useState("");
  const [ecDesde, setEcDesde] = useState(primeroDelAnio);
  const [ecHasta, setEcHasta] = useState(hoyLocal);
  const [viendoEc, setViendoEc] = useState<{ clienteId: string; desde: string; hasta: string } | null>(null);

  const [cobrando, setCobrando] = useState<FacturaACobrar | null>(null);
  const [anulando, setAnulando] = useState<Cobro | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [exito, setExito] = useState<string | null>(null);

  // Sube después de cobrar o anular, para volver a leer saldos y cobros.
  const [recarga, setRecarga] = useState(0);

  useEffect(() => {
    let activo = true;
    cobrosApi
      .cuentas({ corte })
      .then((c) => activo && setCuentas(c))
      .catch((e) => activo && setError(e instanceof Error ? e.message : "No se pudieron cargar las cuentas por cobrar"));
    return () => {
      activo = false;
    };
  }, [corte, recarga]);

  useEffect(() => {
    let activo = true;
    cobrosApi
      .listar({ desde, hasta, clienteId: clienteId || undefined, estado: estado || undefined })
      .then((c) => activo && setCobros(c))
      .catch((e) => activo && setError(e instanceof Error ? e.message : "No se pudieron cargar los cobros"));
    return () => {
      activo = false;
    };
  }, [desde, hasta, clienteId, estado, recarga]);

  useEffect(() => {
    clientesApi.listar().then(setClientes).catch(() => setClientes([]));
  }, []);

  const alternar = (id: string) =>
    setAbiertos((a) => {
      const n = new Set(a);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const vigentes = cobros?.filter((c) => c.estado === "vigente") ?? [];
  const cobradoPeriodo = sumar(vigentes.map((c) => c.monto));
  const vencido30 = cuentas ? sumar([cuentas.tramos["31-60"], cuentas.tramos["61-90"], cuentas.tramos["mas-90"]]) : 0;

  const input = "rounded-md border border-stone-300 bg-white px-3 py-2 text-sm focus:border-stone-500 focus:outline-none";
  const etiqueta = "flex flex-col gap-1 text-xs font-medium text-stone-600";

  const tarjeta = (titulo: string, valor: string, detalle: string, tono = "") => (
    <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
      <div className="text-xs font-semibold tracking-wide text-stone-500 uppercase">{titulo}</div>
      <div className={`mt-1 text-2xl font-semibold tabular-nums ${tono}`}>{valor}</div>
      <div className="text-xs text-stone-500">{detalle}</div>
    </div>
  );

  return (
    <div className="flex flex-col gap-8">
      {cobrando && (
        <RegistrarCobroDialogo
          factura={cobrando}
          onCerrar={() => setCobrando(null)}
          onGuardado={(c) => {
            setCobrando(null);
            setError(null);
            setExito(`Cobro de ${formatoQuetzales(c.monto)} registrado a la ${textoDocumentoCobro(c)} de ${clienteCobro(c)}.`);
            setRecarga((r) => r + 1);
          }}
        />
      )}
      {viendoEc && <EstadoCuentaVista {...viendoEc} onCerrar={() => setViendoEc(null)} />}
      {anulando && (
        <AnularCobroDialogo
          cobro={anulando}
          onCerrar={() => setAnulando(null)}
          onAnulado={(c) => {
            setAnulando(null);
            setError(null);
            setExito(`Cobro de ${formatoQuetzales(c.monto)} anulado: la ${textoDocumentoCobro(c)} vuelve a tener ese saldo.`);
            setRecarga((r) => r + 1);
          }}
        />
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {tarjeta("Por cobrar", cuentas ? formatoQuetzales(cuentas.saldo) : "…", cuentas ? `${cuentas.clientes.length} cliente${cuentas.clientes.length === 1 ? "" : "s"} con saldo al ${formatoDia(cuentas.corte)}` : "")}
        {tarjeta("Más de 30 días", cuentas ? formatoQuetzales(vencido30) : "…", "ventas con más de un mes sin pagarse", vencido30 > 0 ? "text-amber-700" : "")}
        {tarjeta("Más de 90 días", cuentas ? formatoQuetzales(cuentas.tramos["mas-90"]) : "…", "las más atrasadas", cuentas && cuentas.tramos["mas-90"] > 0 ? "text-red-700" : "")}
        {tarjeta("Cobrado", cobros ? formatoQuetzales(cobradoPeriodo) : "…", `del ${formatoDia(desde)} al ${formatoDia(hasta)}`, "text-green-700")}
      </div>

      {exito && <p role="status" className="rounded-md border border-green-200 bg-green-50 px-4 py-2 text-sm text-green-800">{exito}</p>}
      {error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}

      <section className="flex flex-wrap items-end gap-3 rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
        <div className="w-full">
          <h2 className="text-lg font-semibold">Estado de cuenta</h2>
          <p className="text-xs text-stone-500">Lo vendido, lo pagado y el saldo de un cliente en un periodo, listo para imprimir o enviarle en PDF.</p>
        </div>
        <div className={`${etiqueta} min-w-64 flex-1`}>
          Cliente
          <ComboBuscar
            ariaLabel="Cliente del estado de cuenta"
            placeholder="Escribe el nombre o NIT"
            valor={ecCliente}
            onCambiar={setEcCliente}
            opciones={clientes.map((c) => ({ valor: c.id, texto: c.nombre, detalle: formatoNit(c.nit), buscarTambien: c.nit }))}
            className={input}
          />
        </div>
        <label className={etiqueta}>
          Desde
          <input type="date" value={ecDesde} max={ecHasta} onChange={(e) => setEcDesde(e.target.value)} className={input} />
        </label>
        <label className={etiqueta}>
          Hasta
          <input type="date" value={ecHasta} min={ecDesde} max={hoyLocal()} onChange={(e) => setEcHasta(e.target.value)} className={input} />
        </label>
        <button
          type="button"
          disabled={!ecCliente || !ecDesde || !ecHasta}
          onClick={() => setViendoEc({ clienteId: ecCliente, desde: ecDesde, hasta: ecHasta })}
          className="rounded-md bg-stone-800 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700 disabled:opacity-50"
        >
          Ver estado de cuenta
        </button>
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="mr-auto">
            <h2 className="text-lg font-semibold">Cuentas por cobrar</h2>
            <p className="text-xs text-stone-500">Facturas y salidas sin factura con saldo. La antigüedad se cuenta desde su fecha. Toca un cliente para ver el detalle.</p>
          </div>
          <label className={etiqueta}>
            Saldos al
            <input type="date" value={corte} max={hoyLocal()} onChange={(e) => e.target.value && setCorte(e.target.value)} className={input} />
          </label>
          <ExportarBoton cantidad={cuentas?.clientes.length ?? 0} reporte={() => reporteCuentas(cuentas!)} />
        </div>

        <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white shadow-sm">
          <table className="w-full text-sm tabular-nums">
            <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
              <tr className="text-left">
                <th className="px-4 py-3">Cliente</th>
                {TRAMOS.map((t) => (
                  <th key={t.valor} className="px-4 py-3 text-right whitespace-nowrap">{t.texto}</th>
                ))}
                <th className="px-4 py-3 text-right">Saldo</th>
              </tr>
            </thead>
            <tbody>
              {!cuentas ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-stone-500">Cargando…</td>
                </tr>
              ) : cuentas.clientes.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-green-700">Ningún cliente debe nada al {formatoDia(cuentas.corte)}.</td>
                </tr>
              ) : (
                cuentas.clientes.map((c) => (
                  <FilaCliente
                    key={c.cliente.id}
                    cuenta={c}
                    abierto={abiertos.has(c.cliente.id)}
                    onAlternar={() => alternar(c.cliente.id)}
                    onCobrar={puedeCobrar ? (f) => setCobrando({ ...f, clienteNombre: c.cliente.nombre }) : undefined}
                    onEstadoCuenta={() => setViendoEc({ clienteId: c.cliente.id, desde: c.facturas[0]?.fecha.slice(0, 8) + "01", hasta: cuentas.corte })}
                  />
                ))
              )}
            </tbody>
            {cuentas && cuentas.clientes.length > 0 && (
              <tfoot className="border-t border-stone-200 bg-stone-50 font-semibold">
                <tr>
                  <td className="px-4 py-3">Total</td>
                  {TRAMOS.map((t) => (
                    <td key={t.valor} className="px-4 py-3 text-right">{formatoQuetzales(cuentas.tramos[t.valor])}</td>
                  ))}
                  <td className="px-4 py-3 text-right text-base">{formatoQuetzales(cuentas.saldo)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Cobros registrados</h2>
        <div className="flex flex-wrap items-end gap-3 rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
          <label className={etiqueta}>
            Desde
            <input type="date" value={desde} max={hasta} onChange={(e) => setDesde(e.target.value)} className={input} />
          </label>
          <label className={etiqueta}>
            Hasta
            <input type="date" value={hasta} min={desde} onChange={(e) => setHasta(e.target.value)} className={input} />
          </label>
          <div className={`${etiqueta} min-w-64`}>
            Cliente
            <ComboBuscar
              ariaLabel="Cliente"
              placeholder="Todos los clientes"
              valor={clienteId}
              onCambiar={setClienteId}
              opciones={clientes.map((c) => ({ valor: c.id, texto: c.nombre, detalle: formatoNit(c.nit) }))}
              className={input}
            />
          </div>
          <label className={etiqueta}>
            Estado
            <select value={estado} onChange={(e) => setEstado(e.target.value as EstadoCobro | "")} className={input}>
              <option value="">Todos</option>
              <option value="vigente">Vigentes</option>
              <option value="anulado">Anulados</option>
            </select>
          </label>
          {clienteId && (
            <button type="button" onClick={() => setClienteId("")} className="pb-2 text-xs text-stone-500 underline">
              Quitar cliente
            </button>
          )}
          <div className="ml-auto">
            <ExportarBoton
              cantidad={cobros?.length ?? 0}
              reporte={() =>
                reporteCobros(cobros ?? [], [
                  `Del ${formatoDia(desde)} al ${formatoDia(hasta)}`,
                  clienteId ? `Cliente: ${clientes.find((c) => c.id === clienteId)?.nombre ?? ""}` : "",
                  estado ? `Estado: ${estado === "vigente" ? "Vigentes" : "Anulados"}` : "",
                ].filter(Boolean))
              }
            />
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white shadow-sm">
          <table className="w-full text-sm">
            <thead className="border-b border-stone-200 bg-stone-50 text-left text-stone-600">
              <tr>
                <th className="px-4 py-3">Fecha</th>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">Documento</th>
                <th className="px-4 py-3">Forma de pago</th>
                <th className="px-4 py-3 text-right">Monto</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {!cobros ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-stone-500">Cargando…</td>
                </tr>
              ) : cobros.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-stone-500">No hay cobros con estos filtros.</td>
                </tr>
              ) : (
                cobros.map((c) => {
                  const anulado = c.estado === "anulado";
                  return (
                    <tr key={c.id} className={`border-b border-stone-100 last:border-0 ${anulado ? "text-stone-400" : ""}`}>
                      <td className="px-4 py-3 whitespace-nowrap">{formatoDia(c.fecha)}</td>
                      <td className="px-4 py-3">
                        <div className="font-medium">{clienteCobro(c)}</div>
                        {c.observaciones && <div className="text-xs text-stone-500">{c.observaciones}</div>}
                      </td>
                      <td className="px-4 py-3 font-mono whitespace-nowrap">
                        {documentoCobro(c)}
                        {c.salida && <div className="font-sans text-xs text-stone-500">{c.salida.conFactura ? "Anticipo, falta la factura" : "Sin factura"}</div>}
                      </td>
                      <td className="px-4 py-3">
                        <div>{textoForma(c.forma)}{c.banco ? ` · ${c.banco.nombre}` : ""}</div>
                        {c.referencia && <div className="text-xs text-stone-500">N.º {c.referencia}</div>}
                      </td>
                      <td className={`px-4 py-3 text-right font-semibold whitespace-nowrap tabular-nums ${anulado ? "line-through" : ""}`}>{formatoQuetzales(c.monto)}</td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {anulado ? (
                          <span title={`Motivo: ${c.motivoAnulacion}`} className="cursor-help rounded-full bg-stone-200 px-2 py-0.5 text-xs font-medium text-stone-600">
                            Anulado
                          </span>
                        ) : (
                          puedeAnular && (
                            <button type="button" onClick={() => setAnulando(c)} className="text-xs text-red-600 hover:underline">
                              Anular
                            </button>
                          )
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {vigentes.length > 0 && (
              <tfoot className="border-t border-stone-200 bg-stone-50 font-semibold">
                <tr>
                  <td colSpan={4} className="px-4 py-3">
                    Total cobrado ({vigentes.length} cobro{vigentes.length === 1 ? "" : "s"} vigente{vigentes.length === 1 ? "" : "s"})
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{formatoQuetzales(cobradoPeriodo)}</td>
                  <td />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </section>
    </div>
  );
}

/** Un cliente con sus saldos por tramo; al tocarlo muestra sus facturas y salidas pendientes. */
function FilaCliente({
  cuenta: c,
  abierto,
  onAlternar,
  onCobrar,
  onEstadoCuenta,
}: {
  cuenta: CuentaCliente;
  abierto: boolean;
  onAlternar: () => void;
  onCobrar?: (f: CuentaCliente["facturas"][number]) => void;
  onEstadoCuenta: () => void;
}) {
  return (
    <Fragment>
      <tr onClick={onAlternar} aria-expanded={abierto} className="cursor-pointer border-b border-stone-100 hover:bg-amber-50/60">
        <td className="px-4 py-3">
          <div className="flex items-center gap-2 font-medium">
            <span aria-hidden className={`text-xs text-stone-400 transition-transform ${abierto ? "rotate-90" : ""}`}>▶</span>
            {c.cliente.nombre}
          </div>
          <div className="pl-5 text-xs text-stone-500">
            NIT {formatoNit(c.cliente.nit ?? "")} · {c.facturas.length} pendiente{c.facturas.length === 1 ? "" : "s"}
          </div>
        </td>
        {TRAMOS.map((t) => (
          <td key={t.valor} className={`px-4 py-3 text-right ${c.tramos[t.valor] ? "" : "text-stone-300"}`}>
            {c.tramos[t.valor] ? formatoQuetzales(c.tramos[t.valor]) : "—"}
          </td>
        ))}
        <td className="px-4 py-3 text-right font-semibold">{formatoQuetzales(c.saldo)}</td>
      </tr>
      {abierto && (
        <tr className="border-b border-stone-200 bg-stone-50/70">
          <td colSpan={6} className="px-4 py-3">
            <table className="w-full text-sm">
              <thead className="text-xs text-stone-500">
                <tr className="text-left">
                  <th className="py-1 pr-3 font-medium">Documento</th>
                  <th className="py-1 pr-3 font-medium">Fecha</th>
                  <th className="py-1 pr-3 font-medium">Antigüedad</th>
                  <th className="py-1 pr-3 text-right font-medium">Total</th>
                  <th className="py-1 pr-3 text-right font-medium">Pagado</th>
                  <th className="py-1 pr-3 text-right font-medium">Saldo</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {c.facturas.map((f) => (
                  <tr key={f.id} className="border-t border-stone-200">
                    <td className="py-2 pr-3 font-mono">
                      {formatoFactura(f)}
                      {f.tipo === "salida" && <div className="font-sans text-xs text-stone-500">Sin factura</div>}
                    </td>
                    <td className="py-2 pr-3 whitespace-nowrap">{formatoDia(f.fecha)}</td>
                    <td className="py-2 pr-3">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${COLOR_TRAMO[f.tramo]}`}>
                        {f.dias} día{f.dias === 1 ? "" : "s"}
                      </span>
                    </td>
                    <td className="py-2 pr-3 text-right">{formatoQuetzales(f.total)}</td>
                    <td className="py-2 pr-3 text-right text-stone-600">{formatoQuetzales(f.pagado)}</td>
                    <td className="py-2 pr-3 text-right font-semibold">{formatoQuetzales(f.saldo)}</td>
                    <td className="py-2 text-right">
                      {onCobrar && (
                        <button
                          type="button"
                          onClick={() => onCobrar(f)}
                          className="rounded-md bg-stone-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-stone-700"
                        >
                          Cobrar
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button type="button" onClick={onEstadoCuenta} className="mt-2 text-xs font-medium text-stone-700 underline hover:text-stone-900">
              Ver estado de cuenta de {c.cliente.nombre}
            </button>
          </td>
        </tr>
      )}
    </Fragment>
  );
}

type FilaCuentaReporte = { cuenta: CuentaCliente; f: CuentaCliente["facturas"][number] };

function reporteCuentas(cuentas: CuentasPorCobrar): Reporte<FilaCuentaReporte> {
  return {
    titulo: "Cuentas por cobrar",
    archivo: `cuentas-por-cobrar-${cuentas.corte}`,
    filtros: [`Saldos al ${formatoDia(cuentas.corte)}`],
    excel: {
      filas: cuentas.clientes.flatMap((cuenta) => cuenta.facturas.map((f) => ({ cuenta, f }))),
      columnas: [
        { titulo: "Cliente", valor: (r) => r.cuenta.cliente.nombre, ancho: 30 },
        { titulo: "NIT", valor: (r) => formatoNit(r.cuenta.cliente.nit ?? ""), ancho: 14 },
        { titulo: "Documento", valor: (r) => formatoFactura(r.f), ancho: 14 },
        { titulo: "Tipo", valor: (r) => (r.f.tipo === "salida" ? "Sin factura" : "Factura"), ancho: 12 },
        { titulo: "Fecha", valor: (r) => formatoDia(r.f.fecha), ancho: 12 },
        { titulo: "Días", valor: (r) => r.f.dias, tipo: "numero", ancho: 8 },
        { titulo: "Antigüedad", valor: (r) => TRAMOS.find((t) => t.valor === r.f.tramo)?.texto, ancho: 15 },
        { titulo: "Total", valor: (r) => r.f.total, tipo: "dinero", ancho: 14, total: true },
        { titulo: "Pagado", valor: (r) => r.f.pagado, tipo: "dinero", ancho: 14, total: true },
        { titulo: "Saldo", valor: (r) => r.f.saldo, tipo: "dinero", ancho: 14, total: true },
      ],
    },
  };
}

function reporteCobros(cobros: Cobro[], filtros: string[]): Reporte<Cobro> {
  const vigente = (c: Cobro) => c.estado === "vigente";
  return {
    titulo: "Cobros a clientes",
    archivo: "cobros-clientes",
    filtros: [...filtros, ...(cobros.some((c) => !vigente(c)) ? ["Los anulados no suman en los totales"] : [])],
    excel: {
      filas: cobros,
      columnas: [
        { titulo: "Fecha", valor: (c) => formatoDia(c.fecha), ancho: 12 },
        { titulo: "Cliente", valor: clienteCobro, ancho: 30 },
        { titulo: "Documento", valor: documentoCobro, ancho: 14 },
        { titulo: "Tipo", valor: (c) => (c.salida ? (c.salida.conFactura ? "Anticipo" : "Sin factura") : "Factura"), ancho: 12 },
        { titulo: "Forma de pago", valor: (c) => textoForma(c.forma), ancho: 14 },
        { titulo: "Banco", valor: (c) => c.banco?.nombre, ancho: 16 },
        { titulo: "Referencia", valor: (c) => c.referencia, ancho: 16 },
        { titulo: "Monto", valor: (c) => (vigente(c) ? c.monto : null), tipo: "dinero", ancho: 14, total: true },
        { titulo: "Estado", valor: (c) => (vigente(c) ? "Vigente" : `Anulado: ${c.motivoAnulacion}`), ancho: 22 },
        { titulo: "Registró", valor: (c) => c.registradoPor.nombre, ancho: 18 },
      ],
    },
  };
}
