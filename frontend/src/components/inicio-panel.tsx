"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  bancosApi,
  notasEntradaApi,
  productosApi,
  type Banco,
  type NotaEntrada,
  type Producto,
  type RolUsuario,
} from "@/lib/api";
import { formatoFecha, formatoQuetzales } from "@/lib/formato";
import { EstadoNota } from "./notas-tabla";
import { useUsuario } from "./sesion";

const ROLES_NOTAS: RolUsuario[] = ["admin", "secretaria", "bodeguero", "caja"];
const ROLES_BANCOS: RolUsuario[] = ["admin", "secretaria", "caja"];
const ROLES_FACTURACION: RolUsuario[] = ["admin", "secretaria", "caja"];
const ROLES_REGISTRAR: RolUsuario[] = ["admin", "secretaria"];

interface Datos {
  notas: NotaEntrada[] | null;
  bancos: Banco[] | null;
  productos: Producto[] | null;
}

/** Suma en centavos para no acumular errores de coma flotante. */
const sumar = (valores: number[]) => valores.reduce((c, v) => c + Math.round(v * 100), 0) / 100;

function saludo(hora: number) {
  if (hora < 12) return "Buenos días";
  if (hora < 19) return "Buenas tardes";
  return "Buenas noches";
}

const fechaLarga = new Intl.DateTimeFormat("es-GT", { dateStyle: "full" });

export function InicioPanel() {
  const usuario = useUsuario();
  const rol = usuario?.rol;
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState<string | null>(null);
  // La fecha se toma al llegar la sesión (en el navegador), no al generar la página en el servidor.
  const [ahora, setAhora] = useState<Date | null>(null);

  useEffect(() => {
    if (!rol) return;
    let activo = true;
    // Cada rol pide solo lo que puede ver.
    Promise.all([
      ROLES_NOTAS.includes(rol) ? notasEntradaApi.listar() : Promise.resolve(null),
      ROLES_BANCOS.includes(rol) ? bancosApi.listar() : Promise.resolve(null),
      productosApi.listar(),
    ])
      .then(([notas, bancos, productos]) => {
        if (activo) {
          setDatos({ notas, bancos, productos });
          setAhora(new Date());
        }
      })
      .catch((e: Error) => {
        if (activo) setError(e.message);
      });
    return () => {
      activo = false;
    };
  }, [rol]);

  const cargando = !datos && !error;
  const notas = datos?.notas ?? null;
  const pendientes = notas?.filter((n) => n.estado === "pendiente") ?? [];
  const porFacturar = notas?.filter((n) => n.estado === "liberado" && !n.facturadoEn) ?? [];
  const bancosActivos = datos?.bancos?.filter((b) => b.activo) ?? [];
  const materiaActiva = datos?.productos?.filter((p) => p.activo).length ?? 0;
  const recientes = notas?.slice(0, 5) ?? [];

  const accesos = [
    rol && ROLES_REGISTRAR.includes(rol) && { href: "/notas-entrada", texto: "Nueva nota de entrada", principal: true },
    rol === "admin" && { href: "/liberar-pedidos", texto: "Liberar pedidos" },
    rol && ROLES_REGISTRAR.includes(rol) && { href: "/facturacion", texto: "Facturar" },
    rol && ROLES_NOTAS.includes(rol) && { href: "/inventario-notas", texto: "Inventario de notas" },
    { href: "/materia-prima", texto: "Materia prima" },
  ].filter(Boolean) as { href: string; texto: string; principal?: boolean }[];

  return (
    <div className="flex flex-col gap-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">
          {ahora ? saludo(ahora.getHours()) : "Inicio"}
          {ahora && usuario ? `, ${usuario.nombre}` : ""}
        </h1>
        <p className="min-h-5 text-sm text-stone-600 first-letter:uppercase">{ahora ? fechaLarga.format(ahora) : ""}</p>
      </header>

      {error && (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
      )}

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {notas && (
          <Tarjeta
            href={rol === "admin" ? "/liberar-pedidos" : "/inventario-notas"}
            titulo="Pendientes de liberar"
            valor={pendientes.length}
            detalle={formatoQuetzales(sumar(pendientes.map((n) => n.total)))}
            color="amber"
          />
        )}
        {notas && (
          <Tarjeta
            href={rol && ROLES_FACTURACION.includes(rol) ? "/facturacion" : "/inventario-notas"}
            titulo="Por facturar"
            valor={porFacturar.length}
            detalle={formatoQuetzales(sumar(porFacturar.map((n) => n.total)))}
            color="sky"
          />
        )}
        {datos?.bancos && (
          <Tarjeta
            href="/bancos"
            titulo="Saldo en bancos"
            valor={formatoQuetzales(sumar(bancosActivos.map((b) => b.cantidad)))}
            detalle={
              bancosActivos.length
                ? bancosActivos.map((b) => `${b.nombre}: ${formatoQuetzales(b.cantidad)}`).join(" · ")
                : "Aún no hay bancos registrados"
            }
            color="green"
          />
        )}
        <Tarjeta
          href="/materia-prima"
          titulo="Materia prima activa"
          valor={cargando ? "…" : materiaActiva}
          detalle={cargando ? "" : `${datos?.productos?.length ?? 0} registradas en total`}
          color="stone"
        />
      </section>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_18rem] lg:items-start">
        {notas ? (
          <section className="flex flex-col gap-3">
            <div className="flex items-end justify-between gap-3">
              <h2 className="text-lg font-semibold">Últimos pedidos</h2>
              <Link href="/inventario-notas" className="text-sm font-medium text-stone-700 hover:underline">
                Ver todos →
              </Link>
            </div>
            <ul className="divide-y divide-stone-100 overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
              {recientes.length === 0 ? (
                <li className="px-4 py-6 text-center text-sm text-stone-500">Aún no hay pedidos registrados.</li>
              ) : (
                recientes.map((n) => (
                  <li key={n.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <div className="font-mono text-sm font-medium">{n.numeroPedido}</div>
                      <div className="truncate text-xs text-stone-500">
                        {n.lineas.map((l) => `${l.cantidad.toLocaleString("es-GT")} ${l.producto.nombre}`).join(" · ")}
                      </div>
                      <div className="text-xs text-stone-400">{formatoFecha(n.creadoEn)}</div>
                    </div>
                    <div className="flex items-start gap-4">
                      <span className="text-sm font-semibold tabular-nums">{formatoQuetzales(n.total)}</span>
                      <EstadoNota nota={n} />
                    </div>
                  </li>
                ))
              )}
            </ul>
          </section>
        ) : (
          <div />
        )}

        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Accesos rápidos</h2>
          <div className="flex flex-col gap-2">
            {accesos.map((a) => (
              <Link
                key={a.href}
                href={a.href}
                className={
                  a.principal
                    ? "rounded-md bg-stone-800 px-4 py-2.5 text-sm font-medium text-white hover:bg-stone-700"
                    : "rounded-md border border-stone-300 bg-white px-4 py-2.5 text-sm text-stone-700 hover:bg-stone-50"
                }
              >
                {a.principal ? "+ " : ""}
                {a.texto}
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

const COLORES = {
  amber: "border-l-amber-500",
  sky: "border-l-sky-500",
  green: "border-l-green-600",
  stone: "border-l-stone-500",
};

function Tarjeta({
  href,
  titulo,
  valor,
  detalle,
  color,
}: {
  href: string;
  titulo: string;
  valor: string | number;
  detalle: string;
  color: keyof typeof COLORES;
}) {
  return (
    <Link
      href={href}
      className={`group flex flex-col gap-1 rounded-xl border border-l-4 border-stone-200 bg-white p-5 shadow-sm transition hover:shadow-md ${COLORES[color]}`}
    >
      <span className="text-xs font-medium tracking-wide text-stone-500 uppercase">{titulo}</span>
      <span className="text-3xl font-semibold tabular-nums text-stone-900">
        {typeof valor === "number" ? valor.toLocaleString("es-GT") : valor}
      </span>
      <span className="line-clamp-2 text-xs text-stone-500">{detalle}</span>
      <span className="mt-1 text-xs font-medium text-stone-700 opacity-0 transition group-hover:opacity-100">Ver →</span>
    </Link>
  );
}
