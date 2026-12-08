"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { authApi } from "@/lib/api";
import { useUsuario } from "./sesion";

export function AppHeader() {
  const usuario = useUsuario();
  const pathname = usePathname();
  const router = useRouter();
  const [saliendo, setSaliendo] = useState(false);

  async function cerrarSesion() {
    setSaliendo(true);
    await authApi.logout().catch(() => undefined);
    router.replace("/login");
  }

  const enlace = (href: string, texto: string) => (
    <Link
      href={href}
      className={`rounded-md px-3 py-1.5 text-sm ${
        pathname === href
          ? "bg-stone-800 text-white"
          : "text-stone-700 hover:bg-stone-200"
      }`}
    >
      {texto}
    </Link>
  );

  return (
    <header className="border-b border-stone-200 bg-white">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-3">
        <div className="flex items-center gap-6">
          <Link href="/" className="text-lg font-semibold tracking-tight">
            Marfil Cemento
          </Link>
          <nav className="flex gap-1">
            {enlace("/", "Productos")}
            {usuario?.rol === "admin" && enlace("/usuarios", "Usuarios")}
            {enlace("/cuenta", "Mi cuenta")}
          </nav>
        </div>
        <div className="flex items-center gap-3 text-sm">
          {usuario && (
            <span className="text-stone-600">
              {usuario.nombre}{" "}
              <span className="rounded bg-stone-100 px-1.5 py-0.5 text-xs text-stone-500">
                {usuario.rol}
              </span>
            </span>
          )}
          <button
            onClick={cerrarSesion}
            disabled={saliendo}
            className="rounded-md border border-stone-300 px-3 py-1.5 text-stone-700 hover:bg-stone-100 disabled:opacity-50"
          >
            Cerrar sesión
          </button>
        </div>
      </div>
    </header>
  );
}
