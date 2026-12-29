"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  clientesApi,
  facturasApi,
  productosApi,
  salidasApi,
  type Cliente,
  type EstadoFactura,
  type Factura,
  type Producto,
  type Salida,
} from "@/lib/api";
import {
  formatoCantidad,
  formatoDia,
  formatoFactura,
  formatoNit,
  formatoQuetzales,
  formatoSalida,
  hoyLocal,
  nitValido,
} from "@/lib/formato";
import { reporteFacturas } from "@/lib/reportes";
import { CampoDinero } from "./campo-dinero";
import { ComboBuscar } from "./combo-buscar";
import { avanceFactura, pendienteLinea } from "@/lib/salida";
import { textoDocumentoCobro } from "@/lib/cobros";
import { RegistrarCobroDialogo } from "./cobro-dialogo";
import { ExportarBoton } from "./exportar-boton";
import { FacturaVista } from "./factura-vista";
import { ResumenFacturacionClientes } from "./resumen-facturacion";
import { useUsuario } from "./sesion";

/** Igual que el límite del backend. */
const MAX_LINEAS = 30;

/** Mismo cálculo que el backend: enteros para evitar errores de coma flotante. */
function calcularSubtotal(cantidad: number, precio: number) {
  if (!Number.isFinite(cantidad) || !Number.isFinite(precio)) return 0;
  return Math.round((cantidad * Math.round(precio * 10_000)) / 100) / 100;
}
/** Con 2 decimales, o hasta 4 si los tiene: 83.50, 1.0050. */
const textoPrecio = (n?: number) => (n ? (Number(n.toFixed(2)) === n ? n.toFixed(2) : n.toFixed(4)) : "");
const sumar = (montos: number[]) => montos.reduce((c, m) => c + Math.round(m * 100), 0) / 100;

interface LineaForm {
  clave: number;
  productoId: string;
  cantidad: string;
  precio: string;
}

let siguienteClave = 1;
const lineaVacia = (): LineaForm => ({ clave: siguienteClave++, productoId: "", cantidad: "", precio: "" });

/**
 * Se arma solo en el navegador, con la sesión ya cargada: los campos de fecha toman
 * el día de hoy, y eso no se puede calcular al generar la página en el servidor.
 */
export function FacturasClientesPanel() {
  const usuario = useUsuario();
  if (!usuario) return <p className="text-sm text-stone-500">Cargando…</p>;
  return <Contenido />;
}

function Contenido() {
  const usuario = useUsuario();
  const puedeRegistrar = usuario?.rol === "admin" || usuario?.rol === "vendedor" || usuario?.rol === "caja";
  const puedeAnular = usuario?.rol === "admin";
  const puedeCobrar = usuario?.rol === "admin" || usuario?.rol === "secretaria" || usuario?.rol === "caja";
  const [cobrando, setCobrando] = useState<Factura | null>(null);

  const [facturas, setFacturas] = useState<Factura[]>([]);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [productos, setProductos] = useState<Producto[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exito, setExito] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [anulando, setAnulando] = useState<Factura | null>(null);
  const [viendo, setViendo] = useState<Factura | null>(null);
  // Sube cada vez que cambian las facturas, para recalcular el resumen por cliente.
  const [version, setVersion] = useState(0);

  // Formulario
  const [serie, setSerie] = useState("");
  const [numero, setNumero] = useState("");
  const [fecha, setFecha] = useState(hoyLocal);
  const [clienteId, setClienteId] = useState("");
  const [lineas, setLineas] = useState<LineaForm[]>(() => [lineaVacia()]);
  const [observaciones, setObservaciones] = useState("");
  // Salidas con algo por facturar del cliente elegido (se guardan con el cliente al que pertenecen).
  const [salidasCliente, setSalidasCliente] = useState<{ clienteId: string; salidas: Salida[] } | null>(null);
  const [salidaIds, setSalidaIds] = useState<string[]>([]);
  const [recargaSalidas, setRecargaSalidas] = useState(0);
  // Se quiso guardar sin marcar salidas, aunque el cliente tiene pendientes.
  const [avisoSalidas, setAvisoSalidas] = useState(false);
  // Quien compró pidió la factura a otro nombre o NIT.
  const [otroNombre, setOtroNombre] = useState(false);
  // Se elige un cliente guardado, o se escribe uno nuevo que se guarda junto con la factura.
  const [otroNuevo, setOtroNuevo] = useState(false);
  const [otroId, setOtroId] = useState("");
  const [aNombreDe, setANombreDe] = useState("");
  const [aNombreNit, setANombreNit] = useState("");

  // Filtros
  const [desde, setDesde] = useState(() => `${hoyLocal().slice(0, 7)}-01`);
  const [hasta, setHasta] = useState("");
  const [filtroCliente, setFiltroCliente] = useState("");
  const [estado, setEstado] = useState<EstadoFactura | "">("");

  const cargarFacturas = useCallback(async () => {
    try {
      setFacturas(await facturasApi.listar({ desde, hasta, clienteId: filtroCliente, estado: estado || undefined }));
      setVersion((v) => v + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al cargar las facturas");
    }
  }, [desde, hasta, filtroCliente, estado]);

  useEffect(() => {
    let activo = true;
    facturasApi
      .listar({ desde, hasta, clienteId: filtroCliente, estado: estado || undefined })
      .then((data) => {
        if (activo) {
          setFacturas(data);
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
  }, [desde, hasta, filtroCliente, estado]);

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
    if (!clienteId) return;
    let activo = true;
    salidasApi
      .listar({ clienteId, facturada: "no" })
      .then((salidas) => {
        if (activo) setSalidasCliente({ clienteId, salidas: [...salidas].sort((a, b) => a.numero - b.numero) });
      })
      .catch(() => {
        if (activo) setSalidasCliente({ clienteId, salidas: [] });
      });
    return () => {
      activo = false;
    };
  }, [clienteId, recargaSalidas]);

  const pendientesCliente = salidasCliente?.clienteId === clienteId ? salidasCliente.salidas : null;

  function elegirCliente(id: string) {
    setClienteId(id);
    setSalidaIds([]);
    setAvisoSalidas(false);
    quitarOtroNombre();
  }

  function quitarOtroNombre() {
    setOtroNombre(false);
    setOtroNuevo(false);
    setOtroId("");
    setANombreDe("");
    setANombreNit("");
  }

  /** Marca o desmarca salidas y arma las líneas con lo que falta facturar de ellas (conserva los precios ya escritos). */
  function elegirSalidas(ids: string[]) {
    setSalidaIds(ids);
    setAvisoSalidas(false);
    const elegidas = (pendientesCliente ?? []).filter((s) => ids.includes(s.id));
    if (!elegidas.length) {
      setLineas([lineaVacia()]);
      return;
    }
    const cantidades = new Map<string, number>();
    // Precio con el que se entregó; si varía entre salidas, queda el de la más reciente.
    const precios = new Map<string, number>();
    for (const salida of [...elegidas].sort((a, b) => a.fecha.localeCompare(b.fecha) || a.numero - b.numero)) {
      for (const l of salida.lineas) {
        if (!pendienteLinea(l)) continue;
        cantidades.set(l.producto.id, (cantidades.get(l.producto.id) ?? 0) + pendienteLinea(l));
        if (l.precioUnitario > 0) precios.set(l.producto.id, l.precioUnitario);
      }
    }
    setLineas((actuales) =>
      [...cantidades].map(([productoId, cantidad]) => {
        const previa = actuales.find((a) => a.productoId === productoId);
        const precio = previa?.precio || textoPrecio(precios.get(productoId));
        return { clave: siguienteClave++, productoId, cantidad: String(cantidad), precio };
      }),
    );
  }

  const clientesActivos = useMemo(() => clientes.filter((c) => c.activo), [clientes]);

  /** Lo que falta facturar de cada materia prima en las salidas marcadas. */
  const pendienteMarcado = new Map<string, number>();
  for (const s of pendientesCliente ?? []) {
    if (!salidaIds.includes(s.id)) continue;
    for (const l of s.lineas) pendienteMarcado.set(l.producto.id, (pendienteMarcado.get(l.producto.id) ?? 0) + pendienteLinea(l));
  }
  const excede = (l: LineaForm) => salidaIds.length > 0 && !!l.productoId && Number(l.cantidad) > (pendienteMarcado.get(l.productoId) ?? 0);

  /** Las salidas pendientes, de la más antigua, que alcanzan a cubrir justo lo escrito en la factura; null si no alcanzan. */
  function salidasQueCubren(): Salida[] | null {
    const faltan = new Map(lineas.map((l) => [l.productoId, Number(l.cantidad)]));
    const usadas: Salida[] = [];
    for (const s of [...(pendientesCliente ?? [])].sort((a, b) => a.fecha.localeCompare(b.fecha) || a.numero - b.numero)) {
      let usa = false;
      for (const l of s.lineas) {
        const toma = Math.min(faltan.get(l.producto.id) ?? 0, pendienteLinea(l));
        if (toma <= 0) continue;
        faltan.set(l.producto.id, faltan.get(l.producto.id)! - toma);
        usa = true;
      }
      if (usa) usadas.push(s);
    }
    return usadas.length && [...faltan.values()].every((n) => n <= 0) ? usadas : null;
  }
  const nitMalo = otroNombre && otroNuevo && aNombreNit.trim() !== "" && !nitValido(aNombreNit);
  const propuestas = avisoSalidas ? salidasQueCubren() : null;
  const subtotales = lineas.map((l) => calcularSubtotal(Number(l.cantidad), Number(l.precio)));
  const total = sumar(subtotales);
  const vigentes = facturas.filter((f) => f.estado === "vigente");
  const totalListado = sumar(vigentes.map((f) => f.total));

  function cambiarLinea(clave: number, cambios: Partial<LineaForm>) {
    setLineas((actuales) =>
      actuales.map((l) => {
        if (l.clave !== clave) return l;
        const nueva = { ...l, ...cambios };
        // Al elegir la materia prima propone su precio de venta, si tiene uno.
        if (cambios.productoId && !l.precio) {
          const p = productos.find((x) => x.id === cambios.productoId);
          if (p && p.precioVenta > 0) nueva.precio = p.precioVenta.toFixed(2);
        }
        return nueva;
      }),
    );
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!salidaIds.length && pendientesCliente?.length) {
      setAvisoSalidas(true);
      return;
    }
    void guardar(salidaIds);
  }

  async function guardar(ligar: string[]) {
    const cliente = clientes.find((c) => c.id === clienteId);
    setGuardando(true);
    setExito(null);
    try {
      let otro = clientes.find((c) => c.id === otroId);
      if (otroNombre && otroNuevo) {
        otro = await clientesApi.crear({ nombre: aNombreDe.trim(), nit: aNombreNit.trim() });
        const nuevo = otro;
        setClientes((a) => [...a, nuevo].sort((x, y) => x.nombre.localeCompare(y.nombre)));
        // Ya está guardado: si la factura falla, al reintentar no se crea otra vez.
        setOtroNuevo(false);
        setOtroId(nuevo.id);
      }
      const factura = await facturasApi.crear({
        serie: serie.trim() || undefined,
        numero: numero.trim(),
        fecha,
        clienteId,
        lineas: lineas.map((l) => ({ productoId: l.productoId, cantidad: Number(l.cantidad), precioUnitario: Number(l.precio) })),
        observaciones: observaciones.trim() || undefined,
        ...(otroNombre && otro ? { aNombreDe: otro.nombre, aNombreNit: otro.nit } : {}),
        salidaIds: ligar.length ? ligar : undefined,
      });
      setSalidaIds([]);
      setAvisoSalidas(false);
      setRecargaSalidas((n) => n + 1);
      setNumero("");
      setClienteId("");
      quitarOtroNombre();
      setLineas([lineaVacia()]);
      setObservaciones("");
      setFecha(hoyLocal());
      // La serie se queda: normalmente es la misma en las siguientes facturas.
      setError(null);
      setExito(`Factura ${formatoFactura(factura)} registrada para ${cliente?.nombre ?? "el cliente"} por ${formatoQuetzales(factura.total)}.`);
      // Se abre al momento, lista para imprimir o descargar.
      setViendo(factura);
      await cargarFacturas();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al guardar");
    } finally {
      setGuardando(false);
    }
  }

  const filtrosTexto = [
    desde || hasta ? `Fechas: ${desde ? formatoDia(desde) : "inicio"} a ${hasta ? formatoDia(hasta) : "hoy"}` : "",
    filtroCliente ? `Cliente: ${clientes.find((c) => c.id === filtroCliente)?.nombre ?? ""}` : "",
    estado ? `Estado: ${estado === "vigente" ? "Vigentes" : "Anuladas"}` : "",
  ].filter(Boolean);

  const input =
    "w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm focus:border-stone-500 focus:outline-none";
  const etiqueta = "flex flex-col gap-1 text-xs font-medium text-stone-600";

  return (
    <div className="flex flex-col gap-8">
      {viendo && (
        <FacturaVista
          factura={viendo}
          onCerrar={() => setViendo(null)}
          acciones={
            viendo.estado === "vigente" && (puedeAnular || (puedeCobrar && viendo.saldo > 0)) ? (
              <>
                {puedeCobrar && viendo.saldo > 0 && (
                  <button type="button" onClick={() => setCobrando(viendo)} className="rounded-md bg-green-700 px-3 py-2 text-xs font-medium text-white hover:bg-green-800">
                    Registrar cobro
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
      )}
      {cobrando && (
        <RegistrarCobroDialogo
          factura={{ ...cobrando, tipo: "factura", clienteNombre: cobrando.cliente.nombre }}
          onCerrar={() => setCobrando(null)}
          onGuardado={async (c) => {
            setCobrando(null);
            setError(null);
            setExito(`Cobro de ${formatoQuetzales(c.monto)} registrado a la ${textoDocumentoCobro(c)}.`);
            await cargarFacturas();
          }}
        />
      )}
      {anulando && (
        <AnularDialogo
          factura={anulando}
          onCerrar={() => setAnulando(null)}
          onAnulada={async (f) => {
            setAnulando(null);
            setError(null);
            setExito(`Factura ${formatoFactura(f)} anulada.`);
            setRecargaSalidas((n) => n + 1);
            await cargarFacturas();
          }}
        />
      )}

      {puedeRegistrar && (
        <section className="rounded-xl border border-stone-200 bg-white p-6 shadow-sm">
          <h2 className="mb-4 text-lg font-semibold">Nueva factura</h2>
          <form onSubmit={onSubmit} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className={etiqueta}>
              <span>
                Serie <span className="font-normal text-stone-400">(opcional)</span>
              </span>
              <input value={serie} onChange={(e) => setSerie(e.target.value)} maxLength={30} placeholder="Ej. A1B2C3D4" className={`${input} uppercase`} />
            </label>
            <label className={etiqueta}>
              N.º de factura
              <input value={numero} onChange={(e) => setNumero(e.target.value)} required maxLength={30} placeholder="Ej. 1234567890" className={`${input} uppercase`} />
            </label>
            <label className={etiqueta}>
              Fecha
              <input type="date" required value={fecha} max={hoyLocal()} onChange={(e) => setFecha(e.target.value)} className={input} />
            </label>
            <label className={etiqueta}>
              Cliente
              <ComboBuscar
                required
                valor={clienteId}
                onCambiar={elegirCliente}
                placeholder={clientesActivos.length ? "Nombre o NIT" : "Aún no hay clientes"}
                opciones={clientesActivos.map((c) => ({ valor: c.id, texto: c.nombre, detalle: `NIT ${formatoNit(c.nit)}`, buscarTambien: c.nit }))}
                className={input}
              />
            </label>

            {clienteId && (
              <fieldset className="flex flex-col gap-2 rounded-lg border border-stone-200 p-4 sm:col-span-2 lg:col-span-4">
                <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-stone-500">Salidas de bodega que cobra</legend>
                {pendientesCliente === null ? (
                  <p className="text-sm text-stone-500">Buscando salidas por facturar…</p>
                ) : pendientesCliente.length === 0 ? (
                  <p className="text-sm text-stone-500">Este cliente no tiene salidas por facturar. Puedes facturar sin ligar salidas.</p>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-stone-500">
                        Marca las salidas que cobra esta factura: las líneas se llenan con lo que falta facturar. Si facturas solo una parte, baja la cantidad y el resto queda pendiente.
                      </p>
                      <button
                        type="button"
                        onClick={() => elegirSalidas(salidaIds.length === pendientesCliente.length ? [] : pendientesCliente.map((x) => x.id))}
                        className="text-xs font-medium text-stone-700 underline-offset-2 hover:underline"
                      >
                        {salidaIds.length === pendientesCliente.length ? "Quitar todas" : "Marcar todas"}
                      </button>
                    </div>
                    <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
                      {pendientesCliente.map((sal) => {
                        const marcada = salidaIds.includes(sal.id);
                        const [primera, ...resto] = sal.lineas;
                        return (
                          <li key={sal.id}>
                            <label
                              className={`flex cursor-pointer items-start gap-3 rounded-md border px-3 py-2 text-sm ${marcada ? "border-amber-400 bg-amber-50" : "border-stone-200 hover:bg-stone-50"}`}
                            >
                              <input
                                type="checkbox"
                                checked={marcada}
                                onChange={() => elegirSalidas(marcada ? salidaIds.filter((x) => x !== sal.id) : [...salidaIds, sal.id])}
                                className="mt-0.5"
                              />
                              <span className="min-w-0">
                                <span className="font-mono font-medium">{formatoSalida(sal.numero)}</span>
                                <span className="text-stone-500"> · {formatoDia(sal.fecha)}</span>
                                <span className="block truncate text-xs text-stone-600">
                                  {primera ? (resto.length ? `${primera.producto.nombre} y ${resto.length} más` : primera.producto.nombre) : "—"} ·{" "}
                                  {formatoCantidad(avanceFactura(sal).total)} unidades · {formatoQuetzales(sal.total)}
                                </span>
                                {sal.anticipo > 0 && (
                                  <span className="block text-xs text-green-800">Ya pagó {formatoQuetzales(sal.anticipo)}: se aplica a la factura al guardar</span>
                                )}
                                {avanceFactura(sal).parcial && (
                                  <span className="block text-xs font-medium text-amber-800">
                                    Facturado {formatoCantidad(avanceFactura(sal).facturado)}, faltan {formatoCantidad(avanceFactura(sal).falta)}
                                  </span>
                                )}
                              </span>
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                  </>
                )}
              </fieldset>
            )}

            {!!pendientesCliente?.length && (
              <div className="flex flex-col gap-3 rounded-lg border border-stone-200 p-4 sm:col-span-2 lg:col-span-4">
                <label className="flex cursor-pointer items-start gap-3 text-sm">
                  <input type="checkbox" checked={otroNombre} onChange={(e) => (e.target.checked ? setOtroNombre(true) : quitarOtroNombre())} className="mt-0.5" />
                  <span>
                    <span className="font-medium">Facturar a otro nombre o NIT</span>
                    <span className="block text-xs text-stone-500">Cuando lo pide quien compró. La venta y el saldo siguen siendo de quien compró, y su nombre queda en la factura.</span>
                  </span>
                </label>
                {otroNombre && (
                  <div role="radiogroup" aria-label="A nombre de quién" className="grid grid-cols-2 gap-2 sm:max-w-md">
                    {[
                      { nuevo: false, texto: "Cliente guardado" },
                      { nuevo: true, texto: "Cliente nuevo" },
                    ].map((o) => (
                      <label
                        key={o.texto}
                        className={`flex cursor-pointer items-center justify-center rounded-md border px-3 py-2 text-sm has-focus-visible:ring-2 has-focus-visible:ring-stone-400 ${otroNuevo === o.nuevo ? "border-stone-800 bg-stone-800 font-medium text-white" : "border-stone-300 bg-white text-stone-700 hover:bg-stone-50"}`}
                      >
                        <input type="radio" name="otroNuevo" checked={otroNuevo === o.nuevo} onChange={() => setOtroNuevo(o.nuevo)} className="sr-only" />
                        {o.texto}
                      </label>
                    ))}
                  </div>
                )}
                {otroNombre && !otroNuevo && (
                  <label className={etiqueta}>
                    A nombre de
                    <ComboBuscar
                      required
                      valor={otroId}
                      onCambiar={setOtroId}
                      placeholder="Busca por nombre o NIT"
                      vacio="No está guardado: elige «Cliente nuevo» para agregarlo"
                      opciones={clientesActivos
                        .filter((c) => c.id !== clienteId)
                        .map((c) => ({ valor: c.id, texto: c.nombre, detalle: `NIT ${formatoNit(c.nit)}`, buscarTambien: c.nit }))}
                      className={input}
                    />
                  </label>
                )}
                {otroNombre && otroNuevo && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-[2fr_1fr]">
                    <label className={etiqueta}>
                      Nombre
                      <input value={aNombreDe} onChange={(e) => setANombreDe(e.target.value)} required maxLength={120} placeholder="Nombre que llevará la factura" className={input} />
                    </label>
                    <label className={etiqueta}>
                      NIT
                      <input value={aNombreNit} onChange={(e) => setANombreNit(e.target.value)} required maxLength={20} placeholder="1234567-9 o C/F" autoComplete="off" aria-invalid={nitMalo} className={`${input} uppercase ${nitMalo ? "border-red-400" : ""}`} />
                      {nitMalo && <span className="font-normal text-red-600">Solo números, con una K opcional al final, o C/F</span>}
                    </label>
                    <p className="text-xs text-stone-500 sm:col-span-2">Al registrar la factura también queda guardado en Clientes, para la próxima vez.</p>
                  </div>
                )}
              </div>
            )}

            <fieldset className="flex flex-col gap-3 rounded-lg border border-stone-200 p-4 sm:col-span-2 lg:col-span-4">
              <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-stone-500">Materia prima facturada</legend>
              {lineas.map((l, i) => {
                const elegidasEnOtras = new Set(lineas.filter((o) => o.clave !== l.clave).map((o) => o.productoId));
                return (
                  <div key={l.clave} className="grid grid-cols-2 items-start gap-3 border-b border-stone-100 pb-3 last:border-0 last:pb-0 lg:grid-cols-[2rem_1fr_8rem_9rem_9rem_auto]">
                    <span className="hidden pt-7 text-sm font-medium text-stone-400 lg:block">{i + 1}.</span>
                    <label className={`${etiqueta} col-span-2 lg:col-span-1`}>
                      Materia prima
                      <ComboBuscar
                        required
                        valor={l.productoId}
                        onCambiar={(v) => cambiarLinea(l.clave, { productoId: v })}
                        placeholder="Escribe el nombre o código"
                        opciones={productos.map((p) => ({
                          valor: p.id,
                          texto: p.nombre,
                          detalle: p.precioVenta > 0 ? formatoQuetzales(p.precioVenta) : p.codigo,
                          buscarTambien: p.codigo,
                          deshabilitada: elegidasEnOtras.has(p.id),
                        }))}
                        className={input}
                      />
                    </label>
                    <label className={etiqueta}>
                      Cantidad
                      <input type="number" min="1" step="1" required value={l.cantidad} onChange={(e) => cambiarLinea(l.clave, { cantidad: e.target.value })} placeholder="0" aria-invalid={excede(l)} className={`${input} ${excede(l) ? "border-red-400" : ""}`} />
                      {salidaIds.length > 0 && l.productoId && (
                        <span className={`font-normal ${excede(l) ? "text-red-600" : "text-stone-500"}`}>
                          {!pendienteMarcado.get(l.productoId)
                            ? "No está en las salidas marcadas"
                            : excede(l)
                              ? `Solo faltan ${formatoCantidad(pendienteMarcado.get(l.productoId)!)}`
                              : Number(l.cantidad) < pendienteMarcado.get(l.productoId)!
                                ? `Quedarán ${formatoCantidad(pendienteMarcado.get(l.productoId)! - Number(l.cantidad))} por facturar`
                                : "Es todo lo que falta"}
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
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setLineas((a) => [...a, lineaVacia()])}
                  disabled={lineas.length >= MAX_LINEAS || lineas.length >= productos.length}
                  className="rounded-md border border-dashed border-stone-400 px-3 py-1.5 text-sm text-stone-700 hover:bg-stone-50 disabled:opacity-40"
                >
                  + Agregar materia prima
                </button>
                <div className="text-sm text-stone-600">
                  Total de la factura: <span className="text-lg font-semibold tabular-nums text-stone-900">{formatoQuetzales(total)}</span>
                </div>
              </div>
            </fieldset>

            <label className={`${etiqueta} sm:col-span-2 lg:col-span-4`}>
              <span>
                Observaciones <span className="font-normal text-stone-400">(opcional)</span>
              </span>
              <input value={observaciones} onChange={(e) => setObservaciones(e.target.value)} maxLength={300} placeholder="Ej. Pago en efectivo, crédito a 30 días" className={input} />
            </label>

            {avisoSalidas && !salidaIds.length && !!pendientesCliente?.length && (
              <div role="alert" className="flex flex-col gap-3 rounded-md border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 sm:col-span-2 lg:col-span-4">
                <p>
                  <strong>Este cliente tiene salidas por facturar y no marcaste ninguna.</strong>{" "}
                  {otroNombre
                    ? "Una factura a otro nombre tiene que ir ligada a la salida de quien compró."
                    : "Si guardas así, lo de esta factura no se descuenta de ellas y seguirán pendientes igual que ahora."}
                  {!propuestas && " Marca arriba las que cobra esta factura; lo escrito no coincide con lo que falta en ellas."}
                </p>
                <div className="flex flex-wrap gap-2">
                  {propuestas && (
                    <button type="button" disabled={guardando} onClick={() => guardar(propuestas.map((s) => s.id))} className="rounded-md bg-stone-800 px-4 py-2 font-medium text-white hover:bg-stone-700 disabled:opacity-50">
                      Descontar de {propuestas.map((s) => formatoSalida(s.numero)).join(", ")} y guardar
                    </button>
                  )}
                  {!otroNombre && (
                    <button type="button" disabled={guardando} onClick={() => guardar([])} className="rounded-md border border-amber-400 bg-white px-4 py-2 hover:bg-amber-100 disabled:opacity-50">
                      Guardar sin descontar
                    </button>
                  )}
                  <button type="button" onClick={() => setAvisoSalidas(false)} className="rounded-md px-4 py-2 hover:bg-amber-100">
                    Volver
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={guardando || nitMalo || (otroNombre && !pendientesCliente?.length) || lineas.some(excede) || (!!clienteId && !pendientesCliente)}
              className="rounded-md bg-stone-800 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700 disabled:opacity-50 sm:col-span-2 lg:col-span-4"
            >
              {guardando ? "Guardando…" : "Registrar factura"}
            </button>
          </form>
        </section>
      )}

      {exito && (
        <p role="status" className="rounded-md border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">{exito}</p>
      )}
      {error && (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
      )}

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <h2 className="mr-auto text-lg font-semibold">Facturas registradas</h2>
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
            Estado
            <select value={estado} onChange={(e) => setEstado(e.target.value as EstadoFactura | "")} className={input}>
              <option value="">Todas</option>
              <option value="vigente">Vigentes</option>
              <option value="anulada">Anuladas</option>
            </select>
          </label>
          <ExportarBoton cantidad={facturas.length} reporte={() => reporteFacturas(facturas, filtrosTexto)} />
        </div>

        <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
              <tr>
                <th className="px-4 py-3">Factura</th>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">Materia prima</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {cargando ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-stone-500">Cargando…</td>
                </tr>
              ) : facturas.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-stone-500">No hay facturas con estos filtros.</td>
                </tr>
              ) : (
                facturas.map((f) => {
                  const anulada = f.estado === "anulada";
                  return (
                    <tr
                      key={f.id}
                      onClick={() => setViendo(f)}
                      title="Ver la factura"
                      className={`cursor-pointer border-b border-stone-100 last:border-0 hover:bg-amber-50/60 ${anulada ? "text-stone-400" : ""}`}
                    >
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className={`font-mono font-medium ${anulada ? "line-through" : ""}`}>{formatoFactura(f)}</div>
                        <div className="text-xs text-stone-500">{formatoDia(f.fecha)}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium">{f.cliente.nombre}</div>
                        <div className="text-xs text-stone-500">NIT {formatoNit(f.cliente.nit)}</div>
                        {f.aNombreDe && <div className="mt-0.5 text-xs text-stone-600">A nombre de {f.aNombreDe} · NIT {formatoNit(f.aNombreNit ?? "")}</div>}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium">
                          {f.lineas[0] ? (f.lineas.length > 1 ? `${f.lineas[0].producto.nombre} y ${f.lineas.length - 1} más` : f.lineas[0].producto.nombre) : "—"}
                        </div>
                        <div className="text-xs text-stone-500">{formatoCantidad(f.lineas.reduce((t, l) => t + l.cantidad, 0))} unidades</div>
                      </td>
                      <td className={`px-4 py-3 text-right font-semibold tabular-nums whitespace-nowrap ${anulada ? "line-through" : ""}`}>
                        {formatoQuetzales(f.total)}
                      </td>
                      <td className="px-4 py-3">
                        {anulada ? (
                          <span className="rounded-full bg-stone-200 px-2 py-0.5 text-xs font-medium text-stone-600">Anulada</span>
                        ) : f.saldo === 0 ? (
                          <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800">Pagada</span>
                        ) : (
                          <div>
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">{f.pagado > 0 ? "Abonada" : "Por cobrar"}</span>
                            <div className="mt-0.5 text-xs text-stone-500 tabular-nums">Saldo {formatoQuetzales(f.saldo)}</div>
                          </div>
                        )}
                      </td>
                      {/* Los botones de la fila no abren la factura. */}
                      <td className="px-4 py-3 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-3">
                          {puedeAnular && !anulada && (
                            <button type="button" onClick={() => setAnulando(f)} className="text-xs text-red-600 hover:underline">
                              Anular
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setViendo(f)}
                            aria-label={`Ver la factura ${formatoFactura(f)}`}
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
            {vigentes.length > 0 && (
              <tfoot className="border-t border-stone-200 bg-stone-50">
                <tr>
                  <td colSpan={3} className="px-4 py-3 font-semibold">
                    Total facturado ({vigentes.length} vigente{vigentes.length === 1 ? "" : "s"})
                  </td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatoQuetzales(totalListado)}</td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </section>

      <ResumenFacturacionClientes version={version} />
    </div>
  );
}

/** Pide el motivo antes de anular. La factura se conserva, pero ya no suma. */
function AnularDialogo({
  factura,
  onCerrar,
  onAnulada,
}: {
  factura: Factura;
  onCerrar: () => void;
  onAnulada: (f: Factura) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [motivo, setMotivo] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setGuardando(true);
    try {
      onAnulada(await facturasApi.anular(factura.id, motivo.trim()));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al anular");
      setGuardando(false);
    }
  }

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
      aria-labelledby="anular-titulo"
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-stone-200 bg-white p-0 text-stone-900 shadow-xl backdrop:bg-stone-900/50"
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-4 p-6">
        <div>
          <h2 id="anular-titulo" className="text-lg font-semibold">Anular la factura {formatoFactura(factura)}</h2>
          <p className="text-sm text-stone-600">
            {factura.cliente.nombre} · {formatoQuetzales(factura.total)}. Se conserva en la lista como anulada y deja de contar como facturado. No se puede deshacer.
          </p>
        </div>
        <label className="flex flex-col gap-1 text-xs font-medium text-stone-600">
          Motivo
          <input
            required
            autoFocus
            maxLength={200}
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Ej. Error en el NIT, se emitió otra"
            className="w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm focus:border-stone-500 focus:outline-none"
          />
        </label>
        {error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <div className="flex justify-end gap-3">
          <button type="button" onClick={onCerrar} className="rounded-md border border-stone-300 px-4 py-2 text-sm text-stone-700 hover:bg-stone-100">
            Cancelar
          </button>
          <button
            type="submit"
            disabled={guardando || !motivo.trim()}
            className="rounded-md bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
          >
            {guardando ? "Anulando…" : "Anular factura"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
