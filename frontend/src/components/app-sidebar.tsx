"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { authApi, type RolUsuario } from "@/lib/api";
import { EMPRESA } from "@/lib/empresa";
import { LogoEmpresa } from "./logo-empresa";
import { useUsuario } from "./sesion";

interface Opcion {
  href: string;
  texto: string;
  icono: ReactNode;
  /** Roles que la ven; sin roles, la ven todos. */
  roles?: RolUsuario[];
}

interface Grupo {
  /** Sin título, sus opciones van sueltas arriba. */
  titulo?: string;
  opciones: Opcion[];
}

const icono = (d: string) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5 shrink-0" aria-hidden>
    <path d={d} />
  </svg>
);

/** El menú, agrupado por tarea y en el orden en que se trabaja. */
const GRUPOS: Grupo[] = [
  {
    opciones: [
      {
        href: "/",
        texto: "Inicio",
        icono: icono("M3 11l9-8 9 8M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"),
      },
    ],
  },
  {
    titulo: "Compras",
    opciones: [
      {
        href: "/notas-entrada",
        texto: "Notas de entrada",
        icono: icono("M9 4h6a1 1 0 0 1 1 1v1H8V5a1 1 0 0 1 1-1ZM8 6H6a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V7a1 1 0 0 0-1-1h-2M12 11v6M9 14h6"),
        roles: ["admin", "secretaria"],
      },
      {
        href: "/liberar-pedidos",
        texto: "Liberar pedidos",
        icono: icono("M9 12l2 2 4-4M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"),
        roles: ["admin"],
      },
      {
        href: "/facturacion",
        texto: "Facturas de compra",
        icono: icono("M6 2h9l5 5v15H6zM14 2v6h6M9 13h6M9 17h6M9 9h2"),
        roles: ["admin", "secretaria", "caja"],
      },
      {
        href: "/pagos-abasto",
        texto: "Pagos de abasto",
        icono: icono("M4 6h16a1 1 0 0 1 1 1v13H3V7a1 1 0 0 1 1-1ZM3 11h18M8 3v4M16 3v4M9 16l2 2 4-4"),
        roles: ["admin", "secretaria", "caja"],
      },
      {
        href: "/inventario-notas",
        texto: "Consulta de pedidos",
        icono: icono("M4 6h16M4 12h16M4 18h10"),
        roles: ["admin", "secretaria", "bodeguero", "caja"],
      },
    ],
  },
  {
    titulo: "Ventas",
    opciones: [
      {
        href: "/clientes",
        texto: "Clientes",
        icono: icono("M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM19 8v6M22 11h-6"),
        roles: ["admin", "secretaria", "vendedor", "caja"],
      },
      {
        href: "/salidas",
        texto: "Salidas de bodega",
        icono: icono("M3 7h11v10H3zM14 10h4l3 3v4h-7M7 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM17 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z"),
      },
      {
        href: "/facturas-clientes",
        texto: "Facturas a clientes",
        icono: icono("M6 2h9l5 5v15H6zM14 2v6h6M9 12h6M9 16h4M15.5 16.5l1.5 1.5 3-3"),
        roles: ["admin", "secretaria", "vendedor", "caja"],
      },
      {
        href: "/cobros",
        texto: "Cobros a clientes",
        icono: icono("M2 7h20v10H2zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM6 7v10M18 7v10"),
        roles: ["admin", "secretaria", "vendedor", "caja"],
      },
    ],
  },
  {
    titulo: "Inventario",
    opciones: [
      {
        href: "/materia-prima",
        texto: "Materia prima",
        icono: icono("M21 8 12 3 3 8v8l9 5 9-5V8ZM3 8l9 5 9-5M12 13v8"),
      },
      {
        href: "/movimientos",
        texto: "Movimientos de inventario",
        icono: icono("M7 4v16M7 20l-3-3M7 20l3-3M17 20V4M17 4l-3 3M17 4l3 3"),
      },
      {
        href: "/control-mensual",
        texto: "Control mensual",
        icono: icono("M3 3h18v18H3zM3 9h18M3 15h18M9 3v18M15 3v18"),
      },
    ],
  },
  {
    titulo: "Catálogos",
    opciones: [
      {
        href: "/categorias",
        texto: "Categorías",
        icono: icono("M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"),
        roles: ["admin", "secretaria"],
      },
      {
        href: "/unidades",
        texto: "Unidades de medida",
        icono: icono("M3 17 17 3l4 4L7 21l-4-4ZM7 13l2 2M10 10l2 2M13 7l2 2"),
        roles: ["admin", "secretaria"],
      },
      {
        href: "/bancos",
        texto: "Bancos",
        icono: icono("M3 10h18M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 21h18M12 3l9 5H3l9-5Z"),
        roles: ["admin", "secretaria", "caja"],
      },
    ],
  },
  {
    titulo: "Administración",
    opciones: [
      {
        href: "/cierre-mes",
        texto: "Cierre de mes",
        icono: icono("M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4"),
        roles: ["admin"],
      },
      {
        href: "/bitacora",
        texto: "Bitácora de cambios",
        icono: icono("M12 8v4l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"),
        roles: ["admin"],
      },
      {
        href: "/usuarios",
        texto: "Usuarios",
        icono: icono("M16 20v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM22 20v-1a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"),
        roles: ["admin"],
      },
    ],
  },
];

const CUENTA: Opcion = {
  href: "/cuenta",
  texto: "Mi cuenta",
  icono: icono("M20 21v-1a5 5 0 0 0-5-5H9a5 5 0 0 0-5 5v1M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z"),
};

export function AppSidebar() {
  const usuario = useUsuario();
  const pathname = usePathname();
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [saliendo, setSaliendo] = useState(false);

  async function cerrarSesion() {
    setSaliendo(true);
    await authApi.logout().catch(() => undefined);
    router.replace("/login");
  }

  // Un grupo sin opciones para este rol no se muestra.
  const visibles = GRUPOS.map((g) => ({
    ...g,
    opciones: g.opciones.filter((o) => !o.roles || (usuario && o.roles.includes(usuario.rol))),
  })).filter((g) => g.opciones.length > 0);

  const enlace = (o: Opcion) => {
    const activo = o.href === "/" ? pathname === "/" : pathname.startsWith(o.href);
    return (
      <Link
        key={o.href}
        href={o.href}
        onClick={() => setAbierto(false)}
        aria-current={activo ? "page" : undefined}
        className={`flex items-center gap-3 rounded-md px-3 py-1.5 text-sm transition-colors ${
          activo
            ? "bg-stone-700 font-medium text-white"
            : "text-stone-300 hover:bg-stone-800 hover:text-white"
        }`}
      >
        {o.icono}
        {o.texto}
      </Link>
    );
  };

  return (
    <>
      {/* Barra superior solo en pantallas pequeñas */}
      <div className="sticky top-0 z-30 flex items-center justify-between bg-stone-900 px-4 py-3 text-white md:hidden">
        <span className="flex items-center gap-2 font-semibold tracking-tight">
          <LogoEmpresa className="h-8 w-auto rounded bg-white p-0.5" />
          {EMPRESA}
        </span>
        <button
          onClick={() => setAbierto(true)}
          aria-label="Abrir menú"
          className="rounded-md p-1.5 hover:bg-stone-800"
        >
          {icono("M4 6h16M4 12h16M4 18h16")}
        </button>
      </div>

      {abierto && (
        <div
          className="fixed inset-0 z-40 bg-black/40 md:hidden"
          onClick={() => setAbierto(false)}
          aria-hidden
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-stone-900 text-white transition-transform md:sticky md:top-0 md:h-screen md:translate-x-0 ${
          abierto ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between gap-2 px-5 py-5">
          <Link href="/" onClick={() => setAbierto(false)} className="flex min-w-0 flex-1 items-center gap-3">
            <LogoEmpresa className="h-10 w-auto shrink-0 rounded bg-white p-0.5" />
            <span className="text-sm leading-tight font-semibold tracking-tight">{EMPRESA}</span>
          </Link>
          <button
            onClick={() => setAbierto(false)}
            aria-label="Cerrar menú"
            className="rounded-md p-1 text-stone-400 hover:bg-stone-800 hover:text-white md:hidden"
          >
            {icono("M6 6l12 12M18 6 6 18")}
          </button>
        </div>

        <nav aria-label="Menú principal" className="flex flex-1 flex-col gap-3 overflow-y-auto px-3 pb-4 [color-scheme:dark] [scrollbar-width:thin]">
          {visibles.map((g) => (
            <div key={g.titulo ?? "inicio"} role="group" aria-label={g.titulo} className="flex flex-col gap-0.5">
              {g.titulo && (
                <div aria-hidden className="px-3 pb-1 text-xs font-semibold tracking-wide text-stone-400 uppercase">
                  {g.titulo}
                </div>
              )}
              {g.opciones.map(enlace)}
            </div>
          ))}
        </nav>

        <div className="flex flex-col gap-1 border-t border-stone-800 px-3 py-4">
          {enlace(CUENTA)}
          <button
            onClick={cerrarSesion}
            disabled={saliendo}
            className="flex items-center gap-3 rounded-md px-3 py-2 text-left text-sm text-stone-300 hover:bg-stone-800 hover:text-white disabled:opacity-50"
          >
            {icono("M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H3")}
            Cerrar sesión
          </button>
          {usuario && (
            <div className="mt-3 flex items-center gap-3 px-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-700 text-sm font-semibold">
                {usuario.nombre.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-medium">{usuario.nombre}</div>
                <div className="text-xs capitalize text-stone-400">{usuario.rol}</div>
              </div>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
