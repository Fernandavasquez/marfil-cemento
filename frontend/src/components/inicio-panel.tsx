"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  cobrosApi,
  facturasApi,
  inventarioApi,
  notasEntradaApi,
  productosApi,
  resumenFacturacionApi,
  salidasApi,
  esAnulacion,
  type CuentasPorCobrar,
  type Factura,
  type MovimientoInventario,
  type NotaEntrada,
  type Producto,
  type ResumenFacturacion,
  type RolUsuario,
  type Salida,
} from "@/lib/api";
import { DIAS_AVISO, diasRestantes } from "@/lib/abasto";
import { formatoCantidad, formatoDia, formatoQuetzales, formatoSalida, hoyLocal } from "@/lib/formato";
import { GraficasVentas } from "./graficas-ventas";
import { LogoEmpresa } from "./logo-empresa";
import { useUsuario } from "./sesion";

/** Quién ve qué (igual que los permisos del backend, para no pedir lo que no se puede ver). */
const ROLES_NOTAS: RolUsuario[] = ["admin", "secretaria", "bodeguero", "caja"];
const ROLES_FACTURAS: RolUsuario[] = ["admin", "secretaria", "vendedor", "caja"];

const NOMBRE_ROL: Record<RolUsuario, string> = {
  admin: "Administrador",
  secretaria: "Secretaría",
  vendedor: "Ventas",
  caja: "Caja",
  bodeguero: "Bodega",
};

interface Datos {
  productos: Producto[];
  notas: NotaEntrada[] | null;
  salidasMes: Salida[];
  facturasMes: Factura[] | null;
  resumen: ResumenFacturacion | null;
  /** Lo que deben los clientes hoy. */
  cuentas: CuentasPorCobrar | null;
  movimientos: MovimientoInventario[];
}

/** Suma en centavos para no acumular errores de coma flotante. */
const sumar = (valores: number[]) => valores.reduce((c, v) => c + Math.round(v * 100), 0) / 100;

function saludo(hora: number) {
  if (hora < 12) return "Buenos días";
  if (hora < 19) return "Buenas tardes";
  return "Buenas noches";
}

const fechaLarga = new Intl.DateTimeFormat("es-GT", { dateStyle: "full" });
const nombreMes = new Intl.DateTimeFormat("es-GT", { month: "long" });
const diaLocal = (d: Date) => d.toLocaleDateString("en-CA");

export function InicioPanel() {
  const usuario = useUsuario();
  const rol = usuario?.rol;
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState<string | null>(null);
  // La fecha se toma en el navegador al llegar la sesión, no al generar la página en el servidor.
  const [ahora, setAhora] = useState<Date | null>(null);

  useEffect(() => {
    if (!rol) return;
    let activo = true;
    const hoy = new Date();
    const inicioMes = diaLocal(new Date(hoy.getFullYear(), hoy.getMonth(), 1));
    const hace30 = diaLocal(new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - 30));
    const veFacturas = ROLES_FACTURAS.includes(rol);
    Promise.all([
      productosApi.listar(),
      ROLES_NOTAS.includes(rol) ? notasEntradaApi.listar() : Promise.resolve(null),
      salidasApi.listar({ desde: inicioMes, estado: "vigente" }),
      veFacturas ? facturasApi.listar({ desde: inicioMes, estado: "vigente" }) : Promise.resolve(null),
      veFacturas ? resumenFacturacionApi.ver() : Promise.resolve(null),
      inventarioApi.movimientos({ desde: hace30 }),
      veFacturas ? cobrosApi.cuentas() : Promise.resolve(null),
    ])
      .then(([productos, notas, salidasMes, facturasMes, resumen, movimientos, cuentas]) => {
        if (!activo) return;
        setDatos({ productos, notas, salidasMes, facturasMes, resumen, movimientos, cuentas });
        setAhora(hoy);
      })
      .catch((e: Error) => {
        if (activo) setError(e.message);
      });
    return () => {
      activo = false;
    };
  }, [rol]);

  const notas = datos?.notas ?? null;
  const pendientes = notas?.filter((n) => n.estado === "pendiente") ?? [];
  const porFacturar = notas?.filter((n) => n.estado === "liberado" && !n.facturadoEn) ?? [];
  const activos = datos?.productos.filter((p) => p.activo) ?? [];
  const sinExistencia = activos.filter((p) => p.stock <= 0);
  const bajos = activos.filter((p) => p.stock > 0 && p.stockMinimo > 0 && p.stock <= p.stockMinimo);
  const sinPrecio = activos.filter((p) => !(p.precioVenta > 0));
  const unidadesSalidas = datos?.salidasMes.reduce((s, x) => s + x.lineas.reduce((t, l) => t + l.cantidad, 0), 0) ?? 0;
  // Todo lo que pasa del primer tramo de antigüedad (0 a 30 días).
  const vencido = datos?.cuentas ? sumar(datos.cuentas.clientes.flatMap((c) => c.facturas.filter((f) => f.dias > 30).map((f) => f.saldo))) : 0;
  const facturadoMes = sumar(datos?.facturasMes?.map((f) => f.total) ?? []);
  const sinFacturaMes = sumar(datos?.salidasMes.filter((s) => !s.conFactura).map((s) => s.total) ?? []);
  const mes = ahora ? nombreMes.format(ahora) : "este mes";

  // Lo que necesita atención, según lo que cada rol puede resolver.
  const avisos: { texto: string; detalle: string; href: string; tono: "rojo" | "ambar" | "azul" }[] = [];
  if (rol === "admin" && pendientes.length) {
    avisos.push({ texto: `${pendientes.length} pedido${pendientes.length === 1 ? "" : "s"} por recoger`, detalle: "Cuando el piloto lo recoja, libéralo en Liberar pedidos para sumarlo a la existencia.", href: "/liberar-pedidos", tono: "ambar" });
  }
  if ((rol === "admin" || rol === "secretaria" || rol === "caja") && porFacturar.length) {
    avisos.push({ texto: `${porFacturar.length} pedido${porFacturar.length === 1 ? "" : "s"} sin factura de Cementos Progreso`, detalle: formatoQuetzales(sumar(porFacturar.map((n) => n.total))), href: "/facturacion", tono: "azul" });
  }
  const abastoUrgente = notas?.filter((n) => n.formaPago === "abasto" && n.facturadoEn && !n.pagadoEn && diasRestantes(n, hoyLocal())! <= DIAS_AVISO) ?? [];
  if ((rol === "admin" || rol === "secretaria" || rol === "caja") && abastoUrgente.length) {
    const vencidos = abastoUrgente.filter((n) => diasRestantes(n, hoyLocal())! < 0).length;
    avisos.push({
      texto: `${abastoUrgente.length} pago${abastoUrgente.length === 1 ? "" : "s"} de abasto ${vencidos === abastoUrgente.length ? (vencidos === 1 ? "vencido" : "vencidos") : vencidos ? "vencidos o por vencer" : "por vencer"}`,
      detalle: formatoQuetzales(sumar(abastoUrgente.map((n) => n.total))),
      href: "/pagos-abasto",
      tono: vencidos ? "rojo" : "ambar",
    });
  }
  if (datos?.resumen && datos.resumen.montoPorFacturar > 0) {
    const n = datos.resumen.clientes.filter((c) => c.montoPorFacturar > 0).length;
    avisos.push({ texto: `${formatoQuetzales(datos.resumen.montoPorFacturar)} por facturar a clientes`, detalle: `${n} cliente${n === 1 ? "" : "s"} con material despachado sin factura.`, href: "/facturas-clientes", tono: "ambar" });
  }
  if (sinExistencia.length) {
    avisos.push({ texto: `${sinExistencia.length} materia${sinExistencia.length === 1 ? "" : "s"} prima${sinExistencia.length === 1 ? "" : "s"} sin existencia`, detalle: sinExistencia.slice(0, 4).map((p) => p.nombre).join(", ") + (sinExistencia.length > 4 ? "…" : ""), href: "/materia-prima", tono: "rojo" });
  }
  if (bajos.length) {
    avisos.push({ texto: `${bajos.length} con existencia baja`, detalle: bajos.slice(0, 4).map((p) => `${p.nombre} (${formatoCantidad(p.stock)})`).join(", "), href: "/materia-prima", tono: "ambar" });
  }
  if ((rol === "admin" || rol === "secretaria") && sinPrecio.length) {
    avisos.push({ texto: `${sinPrecio.length} materia${sinPrecio.length === 1 ? "" : "s"} prima${sinPrecio.length === 1 ? "" : "s"} sin precio de venta`, detalle: "Ponles precio para que la factura lo proponga y el resumen por cliente salga completo.", href: "/materia-prima", tono: "azul" });
  }

  const accesos = [
    (rol === "admin" || rol === "secretaria") && { href: "/notas-entrada", texto: "Nueva nota de entrada" },
    (rol === "admin" || rol === "bodeguero") && { href: "/salidas", texto: "Registrar salida" },
    (rol === "admin" || rol === "vendedor" || rol === "caja") && { href: "/facturas-clientes", texto: "Nueva factura" },
    rol !== "bodeguero" && { href: "/clientes", texto: "Clientes" },
    rol === "admin" && { href: "/liberar-pedidos", texto: "Liberar pedidos" },
    { href: "/control-mensual", texto: "Control mensual" },
  ].filter(Boolean) as { href: string; texto: string }[];

  // Existencia por categoría, en el orden de su primera materia prima.
  const categorias = new Map<string, Producto[]>();
  for (const p of [...activos].sort((a, b) => a.codigo.localeCompare(b.codigo))) {
    const nombre = p.categoria?.nombre ?? "Sin categoría";
    categorias.set(nombre, [...(categorias.get(nombre) ?? []), p]);
  }
  const recientes = (datos?.movimientos ?? []).slice(0, 8);

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-wrap items-center gap-5 rounded-2xl border border-stone-200 bg-gradient-to-br from-amber-50 via-white to-stone-50 p-6 shadow-sm">
        <LogoEmpresa className="hidden h-16 w-auto sm:block" />
        <div className="mr-auto">
          <h1 className="text-2xl font-semibold tracking-tight">
            {ahora ? saludo(ahora.getHours()) : "Inicio"}
            {ahora && usuario ? `, ${usuario.nombre}` : ""}
          </h1>
          <p className="min-h-5 text-sm text-stone-600 first-letter:uppercase">{ahora ? fechaLarga.format(ahora) : ""}</p>
        </div>
        {rol && <span className="rounded-full bg-stone-800 px-3 py-1 text-xs font-medium text-white">{NOMBRE_ROL[rol]}</span>}
        {rol && (
          <nav aria-label="Accesos rápidos" className="flex w-full flex-wrap gap-2 border-t border-stone-200/70 pt-4">
            {accesos.map((a, i) => (
              <Link
                key={a.href}
                href={a.href}
                className={`rounded-md px-3.5 py-2 text-sm ${
                  i === 0 ? "bg-stone-800 font-medium text-white hover:bg-stone-700" : "border border-stone-300 bg-white text-stone-700 hover:bg-stone-50"
                }`}
              >
                {a.texto}
              </Link>
            ))}
          </nav>
        )}
      </header>

      {error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      {!datos && !error ? (
        <p className="text-sm text-stone-500">Cargando…</p>
      ) : datos ? (
        <>
          {/* Lo del mes en curso. Siempre son 3 o 5 tarjetas: en pantallas chicas la primera ocupa todo el ancho. */}
          <section className={`grid grid-cols-2 gap-4 [&>*:first-child]:col-span-2 ${datos.cuentas && notas ? "xl:grid-cols-5 xl:[&>*:first-child]:col-span-1" : "lg:grid-cols-3 lg:[&>*:first-child]:col-span-1"}`}>
            {datos.facturasMes && (
              <Cifra
                href="/facturas-clientes"
                titulo={`Vendido en ${mes}`}
                valor={formatoQuetzales(sumar([facturadoMes, sinFacturaMes]))}
                detalle={
                  sinFacturaMes > 0
                    ? `Sin factura: ${formatoQuetzales(sinFacturaMes)}`
                    : `${datos.facturasMes.length} factura${datos.facturasMes.length === 1 ? "" : "s"} a clientes`
                }
                color="border-l-green-600"
              />
            )}
            {datos.cuentas && (
              <Cifra
                href="/cobros"
                titulo="Por cobrar"
                valor={formatoQuetzales(datos.cuentas.saldo)}
                detalle={
                  vencido > 0
                    ? `+30 días: ${formatoQuetzales(vencido)}`
                    : `${datos.cuentas.clientes.length} cliente${datos.cuentas.clientes.length === 1 ? "" : "s"} con saldo`
                }
                color="border-l-red-500"
              />
            )}
            <Cifra
              href="/salidas"
              titulo={`Salidas de ${mes}`}
              valor={formatoCantidad(datos.salidasMes.length)}
              detalle={`${formatoCantidad(unidadesSalidas)} unidades despachadas`}
              color="border-l-stone-600"
            />
            {notas && (
              <Cifra
                href={rol === "admin" ? "/liberar-pedidos" : "/inventario-notas"}
                titulo="Pedidos por recoger"
                valor={formatoCantidad(pendientes.length)}
                detalle={formatoQuetzales(sumar(pendientes.map((n) => n.total)))}
                color="border-l-amber-500"
              />
            )}
            {notas && (
              <Cifra
                href={rol === "bodeguero" ? "/inventario-notas" : "/facturacion"}
                titulo="Pedidos por facturar"
                valor={formatoCantidad(porFacturar.length)}
                detalle={formatoQuetzales(sumar(porFacturar.map((n) => n.total)))}
                color="border-l-sky-500"
              />
            )}
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="text-lg font-semibold">Para atender</h2>
            {avisos.length === 0 ? (
              <p className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">Todo al día. No hay nada pendiente.</p>
            ) : (
              <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {avisos.map((a) => (
                  <li key={a.texto}>
                    <Link
                      href={a.href}
                      className={`block h-full rounded-xl border px-4 py-3 text-sm transition hover:shadow ${
                        a.tono === "rojo"
                          ? "border-red-200 bg-red-50 text-red-900"
                          : a.tono === "ambar"
                            ? "border-amber-200 bg-amber-50 text-amber-900"
                            : "border-sky-200 bg-sky-50 text-sky-900"
                      }`}
                    >
                      <div className="font-semibold">{a.texto}</div>
                      <div className="mt-0.5 line-clamp-2 text-xs opacity-80">{a.detalle}</div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>


          {rol && ROLES_FACTURAS.includes(rol) && <GraficasVentas />}

          {/* Existencia por categoría */}
          <section className="flex flex-col gap-3">
            <div className="flex items-end justify-between gap-3">
              <h2 className="text-lg font-semibold">Existencia en bodega</h2>
              <Link href="/materia-prima" className="text-sm font-medium text-stone-700 hover:underline">
                Materia prima →
              </Link>
            </div>
            {categorias.size === 0 ? (
              <p className="rounded-xl border border-stone-200 bg-white px-4 py-6 text-center text-sm text-stone-500">Aún no hay materia prima registrada.</p>
            ) : (
              <div className="columns-1 gap-3 sm:columns-2 xl:columns-3">
                {[...categorias.entries()].map(([nombre, productos]) => (
                  <div key={nombre} className="mb-3 break-inside-avoid rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
                    <div className="mb-2 flex items-baseline justify-between">
                      <h3 className="text-xs font-semibold tracking-wide text-stone-500 uppercase">{nombre}</h3>
                      <span className="text-xs text-stone-400">{formatoCantidad(productos.reduce((s, p) => s + p.stock, 0))} en total</span>
                    </div>
                    <ul className="flex flex-col gap-1.5">
                      {productos.map((p) => {
                        const estado = p.stock <= 0 ? "sin" : p.stockMinimo > 0 && p.stock <= p.stockMinimo ? "bajo" : "ok";
                        const maximo = Math.max(...productos.map((x) => x.stock), 1);
                        return (
                          <li key={p.id} className="text-sm">
                            <div className="flex justify-between gap-2">
                              <span className="truncate" title={`${p.codigo} · ${p.nombre}`}>{p.nombre}</span>
                              <span className={`shrink-0 font-medium tabular-nums ${estado === "sin" ? "text-red-600" : estado === "bajo" ? "text-amber-700" : "text-stone-800"}`}>
                                {formatoCantidad(p.stock)}
                              </span>
                            </div>
                            <div className="mt-0.5 h-1 overflow-hidden rounded-full bg-stone-100" aria-hidden>
                              <div
                                className={`h-full rounded-full ${estado === "sin" ? "bg-red-500" : estado === "bajo" ? "bg-amber-500" : "bg-stone-500"}`}
                                style={{ width: `${Math.max(0, (p.stock / maximo) * 100)}%` }}
                              />
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </section>


          <div className={`grid grid-cols-1 gap-8 lg:items-start ${notas?.length ? "lg:grid-cols-[1fr_20rem]" : ""}`}>
            {/* Actividad reciente */}
            <section className="flex flex-col gap-3">
              <div className="flex items-end justify-between gap-3">
                <h2 className="text-lg font-semibold">Movimientos recientes</h2>
                <Link href="/movimientos" className="text-sm font-medium text-stone-700 hover:underline">
                  Ver todos →
                </Link>
              </div>
              <ul className="divide-y divide-stone-100 overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
                {recientes.length === 0 ? (
                  <li className="px-4 py-6 text-center text-sm text-stone-500">No hay movimientos en los últimos 30 días.</li>
                ) : (
                  recientes.map((m) => <FilaMovimiento key={m.id} m={m} />)
                )}
              </ul>
            </section>

            {notas && notas.length > 0 && (
              <section className="flex flex-col gap-3">
                <div className="flex items-end justify-between gap-3">
                  <h2 className="text-lg font-semibold">Últimos pedidos</h2>
                  <Link href="/inventario-notas" className="text-sm font-medium text-stone-700 hover:underline">
                    Ver →
                  </Link>
                </div>
                <ul className="divide-y divide-stone-100 overflow-hidden rounded-xl border border-stone-200 bg-white text-sm shadow-sm">
                  {notas.slice(0, 4).map((n) => (
                    <li key={n.id} className="flex items-center justify-between gap-2 px-4 py-2.5">
                      <div className="min-w-0">
                        <div className="font-mono font-medium">{n.numeroPedido}</div>
                        <div className="text-xs text-stone-500">{formatoDia(n.fechaPedido)}</div>
                      </div>
                      <div className="text-right">
                        <div className="font-semibold tabular-nums">{formatoQuetzales(n.total)}</div>
                        <div className="text-xs text-stone-500">
                          {n.estado === "pendiente" ? "Por recoger" : n.facturadoEn ? "Facturado" : "Por facturar"}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

        </>
      ) : null}
    </div>
  );
}

function Cifra({ href, titulo, valor, detalle, color }: { href: string; titulo: string; valor: string; detalle: string; color: string }) {
  return (
    <Link href={href} className={`group flex flex-col gap-1 rounded-xl border border-l-4 border-stone-200 bg-white p-3 shadow-sm transition hover:shadow-md sm:p-4 ${color}`}>
      <span className="text-xs font-medium tracking-wide text-stone-500 uppercase first-letter:uppercase">{titulo}</span>
      <span className="truncate text-lg font-semibold sm:text-2xl xl:text-xl 2xl:text-2xl tabular-nums text-stone-900">{valor}</span>
      <span className="text-xs text-stone-500">{detalle}</span>
    </Link>
  );
}

const TIPOS = {
  compra: { texto: "Entrada", clase: "bg-green-100 text-green-800" },
  salida: { texto: "Salida", clase: "bg-stone-200 text-stone-700" },
  ajuste: { texto: "Ajuste", clase: "bg-sky-100 text-sky-800" },
} as const;

function FilaMovimiento({ m }: { m: MovimientoInventario }) {
  const tipo = esAnulacion(m) ? { texto: "Anulada", clase: TIPOS.salida.clase } : TIPOS[m.tipo];
  const origen = m.nota
    ? `Pedido ${m.nota.numeroPedido}`
    : m.salida
      ? `${formatoSalida(m.salida.numero)} · ${m.salida.cliente.nombre}`
      : (m.motivo ?? "Conteo físico");
  return (
    <li className="flex items-center gap-3 px-4 py-2.5 text-sm">
      <span className={`w-16 shrink-0 rounded-full px-2 py-0.5 text-center text-xs font-medium ${tipo.clase}`}>{tipo.texto}</span>
      <div className="min-w-0 flex-1">
        <div className="truncate font-medium">{m.producto.nombre}</div>
        <div className="truncate text-xs text-stone-500">
          {formatoDia(m.fecha)} · {origen}
        </div>
      </div>
      <div className="text-right">
        <div className={`font-semibold tabular-nums ${m.cantidad < 0 ? "text-stone-700" : "text-green-700"}`}>
          {m.cantidad > 0 ? "+" : ""}
          {formatoCantidad(m.cantidad)}
        </div>
        <div className="text-xs text-stone-400">quedan {formatoCantidad(m.stockResultante)}</div>
      </div>
    </li>
  );
}
