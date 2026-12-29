"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  bancosApi,
  clientesApi,
  productosApi,
  salidasApi,
  textoUnidad,
  type Banco,
  type Cliente,
  type EstadoSalida,
  type FiltroFacturada,
  type FormaCobro,
  type Producto,
  type Salida,
} from "@/lib/api";
import { formatoCantidad, formatoDia, formatoFactura, formatoNit, formatoQuetzales, formatoSalida, hoyLocal } from "@/lib/formato";
import { FORMAS_COBRO, pideBanco } from "@/lib/cobros";
import { reporteSalidas } from "@/lib/reportes";
import { avanceFactura, descargarComprobantePdf, llevaComprobante, textoPagado, textoPagoSalida } from "@/lib/salida";
import { AnularSalidaDialogo } from "./anular-salida-dialogo";
import { CampoDinero } from "./campo-dinero";
import { ComboBuscar } from "./combo-buscar";
import { ExportarBoton } from "./exportar-boton";
import { SalidaVista } from "./salida-vista";
import { useUsuario } from "./sesion";

/** Igual que el límite del backend. */
const MAX_LINEAS = 30;

interface LineaForm {
  clave: number;
  productoId: string;
  cantidad: string;
  precio: string;
}

let siguienteClave = 1;
const lineaVacia = (): LineaForm => ({ clave: siguienteClave++, productoId: "", cantidad: "", precio: "" });

/** cantidad × precio en centavos exactos, igual que el backend. */
const calcularSubtotal = (cantidad: number, precio: number) => Math.round((cantidad * Math.round(precio * 10_000)) / 100) / 100 || 0;
const sumar = (montos: number[]) => montos.reduce((c, m) => c + Math.round(m * 100), 0) / 100;

const unidad = (p: Producto, n: number) => textoUnidad(p.unidad, n);

/** Primer día del mes actual, AAAA-MM-DD. */
const inicioDeMes = () => `${hoyLocal().slice(0, 7)}-01`;

/**
 * Se arma solo en el navegador, con la sesión ya cargada: los campos de fecha toman
 * el día de hoy, y eso no se puede calcular al generar la página en el servidor.
 */
export function SalidasPanel() {
  const usuario = useUsuario();
  if (!usuario) return <p className="text-sm text-stone-500">Cargando…</p>;
  return <SalidasPanelContenido />;
}

function SalidasPanelContenido() {
  const usuario = useUsuario();
  const puedeRegistrar = usuario?.rol === "admin" || usuario?.rol === "bodeguero";
  const puedeAnular = usuario?.rol === "admin";
  const puedeCambiarFactura = usuario?.rol === "admin" || usuario?.rol === "vendedor" || usuario?.rol === "caja";
  const [anulando, setAnulando] = useState<Salida | null>(null);
  // La ficha se busca en la lista actual, para mostrar siempre lo último.
  const [viendoId, setViendoId] = useState<string | null>(null);

  const [salidas, setSalidas] = useState<Salida[]>([]);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [productos, setProductos] = useState<Producto[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exito, setExito] = useState<string | null>(null);
  // La última salida sin factura registrada, para darle su comprobante al cliente.
  const [comprobante, setComprobante] = useState<Salida | null>(null);
  const [guardando, setGuardando] = useState(false);

  // Formulario
  const [fecha, setFecha] = useState(hoyLocal);
  const [clienteId, setClienteId] = useState("");
  const [lineas, setLineas] = useState<LineaForm[]>(() => [lineaVacia()]);
  const [conFactura, setConFactura] = useState(true);
  // Empiezan vacíos para que se pregunte siempre al cliente.
  const [cuanto, setCuanto] = useState<"" | "completo" | "parte" | "credito">("");
  const [forma, setForma] = useState<FormaCobro | "">("");
  const [montoPagado, setMontoPagado] = useState("");
  const [bancoId, setBancoId] = useState("");
  const [referencia, setReferencia] = useState("");
  const [bancos, setBancos] = useState<Banco[]>([]);
  // El bodeguero no ve los bancos: un depósito o transferencia lo confirma y registra caja.
  const veBancos = usuario?.rol === "admin";
  const [observaciones, setObservaciones] = useState("");

  // Filtros de la lista
  const [desde, setDesde] = useState(inicioDeMes);
  const [hasta, setHasta] = useState("");
  const [filtroCliente, setFiltroCliente] = useState("");
  const [facturada, setFacturada] = useState<"" | FiltroFacturada>("");
  const [estado, setEstado] = useState<EstadoSalida | "">("");

  const cargarSalidas = useCallback(async () => {
    try {
      setSalidas(await salidasApi.listar({ desde, hasta, clienteId: filtroCliente, facturada: facturada || undefined, estado: estado || undefined }));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al cargar las salidas");
    }
  }, [desde, hasta, filtroCliente, facturada, estado]);

  const cargarProductos = useCallback(async () => {
    try {
      setProductos((await productosApi.listar()).filter((p) => p.activo));
    } catch {
      // Sin la lista no se puede registrar, pero la tabla de salidas sigue sirviendo.
    }
  }, []);

  useEffect(() => {
    let activo = true;
    salidasApi
      .listar({ desde, hasta, clienteId: filtroCliente, facturada: facturada || undefined, estado: estado || undefined })
      .then((data) => {
        if (activo) {
          setSalidas(data);
          setError(null);
        }
      })
      .catch((e: Error) => {
        if (activo) setError(e.message);
      })
      .finally(() => {
        if (activo) setCargando(false);
      });
    return () => {
      activo = false;
    };
  }, [desde, hasta, filtroCliente, facturada, estado]);

  useEffect(() => {
    let activo = true;
    clientesApi
      .listar()
      .then((data) => {
        if (activo) setClientes(data);
      })
      .catch(() => undefined);
    productosApi
      .listar()
      .then((data) => {
        if (activo) setProductos(data.filter((p) => p.activo));
      })
      .catch(() => undefined);
    return () => {
      activo = false;
    };
  }, []);

  useEffect(() => {
    if (!veBancos) return;
    let activo = true;
    bancosApi
      .listar()
      .then((b) => {
        if (activo) setBancos(b.filter((x) => x.activo));
      })
      .catch(() => undefined);
    return () => {
      activo = false;
    };
  }, [veBancos]);

  const clientesActivos = useMemo(() => clientes.filter((c) => c.activo), [clientes]);
  const porId = useMemo(() => new Map(productos.map((p) => [p.id, p])), [productos]);

  /** Líneas que piden más de lo que hay en el sistema. */
  const faltantes = lineas.filter((l) => {
    const p = porId.get(l.productoId);
    return p && Number(l.cantidad) > p.stock;
  });

  const subtotales = lineas.map((l) => calcularSubtotal(Number(l.cantidad), Number(l.precio)));
  const total = sumar(subtotales);
  const pagaAhora = cuanto === "completo" ? total : cuanto === "parte" ? Number(montoPagado) || 0 : 0;
  const debera = Math.round((total - pagaAhora) * 100) / 100;
  // Una parte tiene que ser menos que el total; si es todo, va como completo.
  const registraCaja = forma !== "" && pideBanco(forma) && !veBancos;
  const parteMala = cuanto === "parte" && !registraCaja && montoPagado !== "" && total > 0 && (pagaAhora <= 0 || debera <= 0);
  const totalListado = sumar(salidas.filter((s) => s.estado === "vigente").map((s) => s.total));

  /** Al elegir la materia prima propone su precio de venta. */
  function elegirProducto(clave: number, productoId: string) {
    const p = porId.get(productoId);
    cambiarLinea(clave, { productoId, precio: p && p.precioVenta > 0 ? p.precioVenta.toFixed(2) : "" });
  }

  function cambiarLinea(clave: number, cambios: Partial<LineaForm>) {
    setLineas((actuales) => actuales.map((l) => (l.clave === clave ? { ...l, ...cambios } : l)));
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formaPago = cuanto === "credito" ? "credito" : forma;
    if (!cuanto || !formaPago) return;
    const cliente = clientes.find((c) => c.id === clienteId);
    setGuardando(true);
    setExito(null);
    setComprobante(null);
    try {
      const salida = await salidasApi.crear({
        fecha,
        clienteId,
        lineas: lineas.map((l) => ({ productoId: l.productoId, cantidad: Number(l.cantidad), precioUnitario: Number(l.precio) })),
        conFactura,
        formaPago,
        pago:
          cuanto === "credito" || registraCaja
            ? undefined
            : { monto: pagaAhora, bancoId: (pideBanco(forma as FormaCobro) && bancoId) || undefined, referencia: (forma !== "efectivo" && referencia.trim()) || undefined },
        observaciones: observaciones.trim() || undefined,
      });
      setConFactura(true);
      setCuanto("");
      setForma("");
      setMontoPagado("");
      setBancoId("");
      setReferencia("");
      setComprobante(llevaComprobante(salida) ? salida : null);
      setClienteId("");
      setLineas([lineaVacia()]);
      setObservaciones("");
      setFecha(hoyLocal());
      setError(null);
      setExito(`Salida ${formatoSalida(salida.numero)} registrada para ${cliente?.nombre ?? "el cliente"}. La existencia ya se descontó.${salida.pagado > 0 ? ` Se registró el pago de ${formatoQuetzales(salida.pagado)}.` : ""}`);
      await Promise.all([cargarSalidas(), cargarProductos()]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al guardar");
      // La existencia pudo cambiar por otra salida: muestra la actual.
      await cargarProductos();
    } finally {
      setGuardando(false);
    }
  }

  async function cambiarFactura(s: Salida) {
    setExito(null);
    setComprobante(null);
    try {
      const nueva = await salidasApi.cambiarFactura(s.id, !s.conFactura);
      setError(null);
      setExito(
        nueva.conFactura
          ? `Salida ${formatoSalida(nueva.numero)}: ahora es con factura y queda por facturar.`
          : `Salida ${formatoSalida(nueva.numero)}: ahora es sin factura. Registra sus pagos en Cobros a clientes.`,
      );
      setComprobante(llevaComprobante(nueva) ? nueva : null);
      await cargarSalidas();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cambiar la salida");
    }
  }

  const filtrosTexto = [
    desde || hasta ? `Fechas: ${desde ? formatoDia(desde) : "inicio"} a ${hasta ? formatoDia(hasta) : "hoy"}` : "",
    filtroCliente ? `Cliente: ${clientes.find((c) => c.id === filtroCliente)?.nombre ?? ""}` : "",
    facturada ? `Factura: ${{ no: "Por facturar", si: "Facturadas", "no-quiere": "No quiere factura" }[facturada]}` : "",
    estado ? `Estado: ${estado === "vigente" ? "Vigentes" : "Anuladas"}` : "",
  ].filter(Boolean);

  const input =
    "w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm focus:border-stone-500 focus:outline-none";
  const etiqueta = "flex flex-col gap-1 text-xs font-medium text-stone-600";

  return (
    <div className="flex flex-col gap-8">
      {anulando && (
        <AnularSalidaDialogo
          salida={anulando}
          onCerrar={() => setAnulando(null)}
          onAnulada={async (s) => {
            setAnulando(null);
            setError(null);
            setExito(`Salida ${formatoSalida(s.numero)} anulada; la existencia se devolvió.`);
            await Promise.all([cargarSalidas(), cargarProductos()]);
          }}
        />
      )}
      {puedeRegistrar && (
        <section className="rounded-xl border border-stone-200 bg-white p-6 shadow-sm">
          <h2 className="mb-4 text-lg font-semibold">Nueva salida</h2>
          <form onSubmit={onSubmit} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className={etiqueta}>
              Fecha
              <input type="date" required value={fecha} max={hoyLocal()} onChange={(e) => setFecha(e.target.value)} className={input} />
            </label>
            <label className={`${etiqueta} sm:col-span-1 lg:col-span-2`}>
              Cliente
              <ComboBuscar
                required
                valor={clienteId}
                onCambiar={setClienteId}
                placeholder={clientesActivos.length ? "Escribe el nombre o NIT del cliente" : "Aún no hay clientes"}
                opciones={clientesActivos.map((c) => ({ valor: c.id, texto: c.nombre, detalle: `NIT ${formatoNit(c.nit)}`, buscarTambien: c.nit }))}
                className={input}
              />
              {clientesActivos.length === 0 && (
                <span className="font-normal text-stone-500">
                  {usuario?.rol === "admin" ? (
                    <Link href="/clientes" className="underline">
                      Agregar clientes
                    </Link>
                  ) : (
                    "Pide a caja, vendedor o secretaria que registre al cliente."
                  )}
                </span>
              )}
            </label>

            <fieldset className="flex flex-col gap-1 sm:col-span-2 lg:col-span-1">
              <legend className="mb-1 text-xs font-medium text-stone-600">¿El cliente quiere factura?</legend>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { valor: true, texto: "Sí" },
                  { valor: false, texto: "No" },
                ].map((o) => (
                  <label
                    key={o.texto}
                    className={`flex cursor-pointer items-center justify-center gap-2 rounded-md border px-3 py-2 text-sm has-focus-visible:ring-2 has-focus-visible:ring-stone-400 ${conFactura === o.valor ? "border-stone-800 bg-stone-800 font-medium text-white" : "border-stone-300 bg-white text-stone-700 hover:bg-stone-50"}`}
                  >
                    <input type="radio" name="conFactura" checked={conFactura === o.valor} onChange={() => setConFactura(o.valor)} className="sr-only" />
                    {o.texto}
                  </label>
                ))}
              </div>
              {!conFactura && <p className="text-xs text-stone-500">Se le da comprobante de venta y se cobra en Cobros a clientes.</p>}
            </fieldset>

            <fieldset className="flex flex-col gap-3 rounded-lg border border-stone-200 p-4 sm:col-span-2 lg:col-span-4">
              <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-stone-500">Materia prima que sale</legend>
              {lineas.map((l, i) => {
                const elegidasEnOtras = new Set(lineas.filter((o) => o.clave !== l.clave).map((o) => o.productoId));
                const p = porId.get(l.productoId);
                const pide = Number(l.cantidad);
                const falta = p && pide > p.stock;
                return (
                  <div key={l.clave} className="grid grid-cols-2 items-start gap-3 border-b border-stone-100 pb-3 last:border-0 last:pb-0 lg:grid-cols-[2rem_1fr_9rem_8rem_9rem_auto]">
                    <span className="hidden pt-7 text-sm font-medium text-stone-400 lg:block">{i + 1}.</span>
                    <label className={`${etiqueta} col-span-2 lg:col-span-1`}>
                      Materia prima
                      <ComboBuscar
                        required
                        valor={l.productoId}
                        onCambiar={(v) => elegirProducto(l.clave, v)}
                        placeholder="Escribe el nombre o código"
                        opciones={productos.map((prod) => ({
                          valor: prod.id,
                          texto: prod.nombre,
                          detalle: `hay ${formatoCantidad(prod.stock)}`,
                          buscarTambien: prod.codigo,
                          deshabilitada: elegidasEnOtras.has(prod.id),
                        }))}
                        className={input}
                      />
                    </label>
                    <label className={etiqueta}>
                      Cantidad
                      <input
                        type="number"
                        inputMode="numeric"
                        min="1"
                        step="1"
                        required
                        value={l.cantidad}
                        onChange={(e) => cambiarLinea(l.clave, { cantidad: e.target.value })}
                        placeholder="0"
                        aria-invalid={!!falta}
                        className={`${input} ${falta ? "border-red-400" : ""}`}
                      />
                      {p && (
                        <span className={`font-normal ${falta ? "text-red-600" : "text-stone-500"}`}>
                          {falta
                            ? `Solo hay ${formatoCantidad(p.stock)} ${unidad(p, p.stock)}`
                            : pide > 0
                              ? `Quedarán ${formatoCantidad(p.stock - pide)}`
                              : `Hay ${formatoCantidad(p.stock)} ${unidad(p, p.stock)}`}
                        </span>
                      )}
                    </label>
                    <label className={etiqueta}>
                      Precio c/u
                      <CampoDinero required decimales={4} value={l.precio} onChange={(v) => cambiarLinea(l.clave, { precio: v })} placeholder="0.00" className={input} />
                    </label>
                    <div className={etiqueta}>
                      Subtotal
                      <div className="rounded-md border border-stone-200 bg-stone-50 px-3 py-2 text-right text-sm font-medium tabular-nums text-stone-800">
                        {formatoQuetzales(subtotales[i])}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setLineas((a) => a.filter((x) => x.clave !== l.clave))}
                      disabled={lineas.length === 1}
                      title="Quitar esta línea"
                      className="mt-5 rounded-md px-3 py-2 text-sm text-red-600 hover:bg-red-50 disabled:invisible"
                    >
                      Quitar
                    </button>
                  </div>
                );
              })}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setLineas((a) => [...a, lineaVacia()])}
                  disabled={lineas.length >= MAX_LINEAS || lineas.length >= productos.length}
                  className="rounded-md border border-dashed border-stone-400 px-3 py-1.5 text-sm text-stone-700 hover:bg-stone-50 disabled:opacity-40"
                >
                  + Agregar materia prima
                </button>
                <p className="text-sm text-stone-600">
                  Total de la salida <strong className="ml-2 text-xl text-stone-900 tabular-nums">{formatoQuetzales(total)}</strong>
                </p>
              </div>
            </fieldset>

            <fieldset className="flex flex-col gap-3 rounded-lg border border-stone-200 p-4 sm:col-span-2 lg:col-span-4">
              <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-stone-500">Pago</legend>
              <div role="radiogroup" aria-label="Cuánto paga ahora" className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {(
                  [
                    { valor: "completo", texto: "Paga completo" },
                    { valor: "parte", texto: "Paga una parte" },
                    { valor: "credito", texto: "A crédito, paga después" },
                  ] as const
                ).map((o) => (
                  <label
                    key={o.valor}
                    className={`flex cursor-pointer items-center justify-center rounded-md border px-3 py-2 text-sm has-focus-visible:ring-2 has-focus-visible:ring-stone-400 ${cuanto === o.valor ? "border-stone-800 bg-stone-800 font-medium text-white" : "border-stone-300 bg-white text-stone-700 hover:bg-stone-50"}`}
                  >
                    <input type="radio" name="cuanto" required checked={cuanto === o.valor} onChange={() => setCuanto(o.valor)} className="sr-only" />
                    {o.texto}
                  </label>
                ))}
              </div>
              {(cuanto === "completo" || cuanto === "parte") && (
                <div className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <label className={etiqueta}>
                    Forma de pago
                    <select required value={forma} onChange={(e) => setForma(e.target.value as FormaCobro | "")} className={input}>
                      <option value="">Elige la forma</option>
                      {FORMAS_COBRO.map((f) => (
                        <option key={f.valor} value={f.valor}>
                          {f.texto}
                        </option>
                      ))}
                    </select>
                  </label>
                  {cuanto === "parte" && !registraCaja && (
                    <label className={etiqueta}>
                      ¿Cuánto paga?
                      <CampoDinero required value={montoPagado} onChange={setMontoPagado} placeholder="0.00" aria-invalid={parteMala} className={`${input} ${parteMala ? "border-red-400" : ""}`} />
                      {parteMala && <span className="font-normal text-red-600">Debe ser menos que el total; si paga todo, elige «Paga completo»</span>}
                    </label>
                  )}
                  {forma !== "" && pideBanco(forma) && veBancos && (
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
                  )}
                  {forma !== "" && forma !== "efectivo" && !registraCaja && (
                    <label className={etiqueta}>
                      {forma === "cheque" ? "Número de cheque" : "Número de boleta"}
                      <input maxLength={60} value={referencia} onChange={(e) => setReferencia(e.target.value)} className={input} />
                    </label>
                  )}
                </div>
              )}
              {cuanto && total > 0 && !parteMala && (
                <p className="text-sm text-stone-600">
                  {registraCaja ? (
                    "Se anota la forma de pago. Caja registra el dinero en Cobros a clientes cuando lo vea en el banco."
                  ) : (
                    <>
                      Paga ahora <strong className="tabular-nums text-stone-900">{formatoQuetzales(pagaAhora)}</strong> · Queda debiendo{" "}
                      <strong className={`tabular-nums ${debera > 0 ? "text-red-700" : "text-green-700"}`}>{formatoQuetzales(debera)}</strong>
                    </>
                  )}
                </p>
              )}
            </fieldset>
            <label className={`${etiqueta} sm:col-span-2 lg:col-span-4`}>
              <span>
                Observaciones <span className="font-normal text-stone-400">(opcional)</span>
              </span>
              <input
                value={observaciones}
                onChange={(e) => setObservaciones(e.target.value)}
                maxLength={300}
                placeholder="Ej. Piloto, placa del camión, n.º de envío"
                className={input}
              />
            </label>

            {faltantes.length > 0 && (
              <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800 sm:col-span-2 lg:col-span-4">
                No hay suficiente en el sistema. Si en bodega sí hay, el administrador debe corregir la existencia en{" "}
                <Link href="/materia-prima" className="font-medium underline">
                  Materia prima
                </Link>{" "}
                (Ajustar existencia).
              </p>
            )}

            <button
              type="submit"
              disabled={guardando || parteMala || faltantes.length > 0}
              className="rounded-md bg-stone-800 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700 disabled:opacity-50 sm:col-span-2 lg:col-span-4"
            >
              {guardando ? "Guardando…" : "Registrar salida"}
            </button>
          </form>
        </section>
      )}

      {exito && (
        <p role="status" className="rounded-md border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
          {exito}
          {comprobante && (
            <button
              type="button"
              onClick={() => descargarComprobantePdf(comprobante).catch(() => setError("No se pudo generar el comprobante"))}
              className="ml-3 font-medium underline hover:text-green-950"
            >
              Descargar comprobante
            </button>
          )}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
      )}

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="mr-auto">
            <h2 className="text-lg font-semibold">Salidas registradas</h2>
            <p className="text-sm text-stone-600">
              Total: <strong className="text-stone-900 tabular-nums">{formatoQuetzales(totalListado)}</strong>
              {salidas.some((s) => s.estado === "anulada") && " (sin las anuladas)"}
            </p>
          </div>
          <label className={etiqueta}>
            Desde
            <input type="date" value={desde} max={hasta || undefined} onChange={(e) => setDesde(e.target.value)} className={input} />
          </label>
          <label className={etiqueta}>
            Hasta
            <input type="date" value={hasta} min={desde || undefined} onChange={(e) => setHasta(e.target.value)} className={input} />
          </label>
          <label className={etiqueta}>
            Cliente
            <div className="min-w-56">
              <ComboBuscar
                valor={filtroCliente}
                onCambiar={setFiltroCliente}
                ariaLabel="Filtrar por cliente"
                opciones={[{ valor: "", texto: "Todos" }, ...clientes.map((c) => ({ valor: c.id, texto: c.nombre, detalle: formatoNit(c.nit), buscarTambien: c.nit }))]}
                className={input}
              />
            </div>
          </label>
          <label className={etiqueta}>
            Factura
            <select value={facturada} onChange={(e) => setFacturada(e.target.value as "" | FiltroFacturada)} className={input}>
              <option value="">Todas</option>
              <option value="no">Por facturar</option>
              <option value="si">Facturadas</option>
              <option value="no-quiere">No quiere factura</option>
            </select>
          </label>
          <label className={etiqueta}>
            Estado
            <select value={estado} onChange={(e) => setEstado(e.target.value as EstadoSalida | "")} className={input}>
              <option value="">Todas</option>
              <option value="vigente">Vigentes</option>
              <option value="anulada">Anuladas</option>
            </select>
          </label>
          <ExportarBoton cantidad={salidas.length} reporte={() => reporteSalidas(salidas, filtrosTexto)} />
        </div>

        {(() => {
          const viendo = salidas.find((x) => x.id === viendoId);
          return viendo ? (
            <SalidaVista
              salida={viendo}
              onCerrar={() => setViendoId(null)}
              acciones={
                viendo.estado === "vigente" && (puedeAnular || (puedeCambiarFactura && !viendo.facturas.length)) ? (
                  <>
                    {puedeCambiarFactura && !viendo.facturas.length && (
                      <button type="button" onClick={() => cambiarFactura(viendo)} className="text-xs text-stone-700 underline hover:text-stone-900">
                        {viendo.conFactura ? "Cambiar a sin factura" : "Cambiar a con factura"}
                      </button>
                    )}
                    {puedeAnular && (
                      <button type="button" onClick={() => setAnulando(viendo)} className="text-xs text-red-600 hover:underline">
                        Anular
                      </button>
                    )}
                  </>
                ) : undefined
              }
            />
          ) : null;
        })()}
        <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
              <tr>
                <th className="px-4 py-3">Salida</th>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3 max-sm:hidden">Materia prima</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3 max-md:hidden">Registró</th>
                <th className="px-4 py-3 max-sm:hidden" />
              </tr>
            </thead>
            <tbody>
              {cargando ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-stone-500">Cargando…</td>
                </tr>
              ) : salidas.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-stone-500">No hay salidas en estas fechas.</td>
                </tr>
              ) : (
                salidas.map((s) => {
                  const [primera, ...resto] = s.lineas;
                  const anulada = s.estado === "anulada";
                  return (
                    <tr
                      key={s.id}
                      onClick={() => setViendoId(s.id)}
                      title="Ver la ficha de la salida"
                      className={`cursor-pointer border-b border-stone-100 last:border-0 hover:bg-amber-50/60 ${anulada ? "text-stone-400" : ""}`}
                    >
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className={`font-mono font-medium ${anulada ? "line-through" : ""}`}>{formatoSalida(s.numero)}</div>
                        <div className="text-xs text-stone-500">{formatoDia(s.fecha)}</div>
                        {anulada ? (
                          <span className="mt-1 inline-block rounded-full bg-stone-200 px-2 py-0.5 text-[11px] font-medium text-stone-600" title={s.motivoAnulacion ?? undefined}>
                            Anulada
                          </span>
                        ) : avanceFactura(s).parcial ? (
                          <>
                            <span className="mt-1 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800" title={`Factura ${s.facturas.map(formatoFactura).join(", ")}`}>
                              Facturado {formatoCantidad(avanceFactura(s).facturado)} de {formatoCantidad(avanceFactura(s).total)}
                            </span>
                            <div className="mt-0.5 text-[11px] text-amber-800">Faltan {formatoCantidad(avanceFactura(s).falta)}</div>
                          </>
                        ) : s.facturas.length ? (
                          <span className="mt-1 inline-block rounded-full bg-green-100 px-2 py-0.5 text-[11px] font-medium text-green-800" title="Facturas que cobran esta salida">
                            Factura {s.facturas.map(formatoFactura).join(", ")}
                          </span>
                        ) : !s.conFactura ? (
                          <span className="mt-1 inline-block rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-medium text-sky-800">No quiere factura</span>
                        ) : (
                          <span className="mt-1 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">Por facturar</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium">{s.cliente.nombre}</div>
                        <div className="text-xs text-stone-500">NIT {formatoNit(s.cliente.nit)}</div>
                        {/* En celular la materia prima va aquí, sin columnas aparte. */}
                        <div className="mt-1 text-xs text-stone-700 sm:hidden">
                          {primera ? (resto.length ? `${primera.producto.nombre} y ${resto.length} más` : primera.producto.nombre) : "—"} ·{" "}
                          {formatoCantidad(s.lineas.reduce((t, l) => t + l.cantidad, 0))} u.
                        </div>
                      </td>
                      <td className="px-4 py-3 max-sm:hidden">
                        <div className="font-medium">
                          {primera ? (resto.length ? `${primera.producto.nombre} y ${resto.length} más` : primera.producto.nombre) : "—"}
                        </div>
                        <div className="text-xs text-stone-500">{formatoCantidad(s.lineas.reduce((t, l) => t + l.cantidad, 0))} unidades</div>
                      </td>
                      <td className={`px-4 py-3 text-right font-semibold whitespace-nowrap tabular-nums ${anulada ? "line-through" : ""}`}>
                        {formatoQuetzales(s.total)}
                        {s.formaPago && <div className="text-xs font-normal text-stone-500">{textoPagoSalida(s)}</div>}
                        {textoPagado(s) && <div className={`text-xs font-normal ${s.pagado >= s.total ? "text-green-700" : "text-stone-600"}`}>{textoPagado(s)}</div>}
                      </td>
                      <td className="px-4 py-3 text-xs text-stone-600 max-md:hidden">{s.registradoPor.nombre}</td>
                      {/* Los botones de la fila no abren la ficha. */}
                      <td className="px-4 py-3 text-right whitespace-nowrap max-sm:hidden" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-3">
                          {puedeAnular && !anulada && (
                            <button type="button" onClick={() => setAnulando(s)} className="text-xs text-red-600 hover:underline">
                              Anular
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setViendoId(s.id)}
                            aria-label={`Ver la salida ${formatoSalida(s.numero)}`}
                            className="rounded-md border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100"
                          >
                            Ver
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
