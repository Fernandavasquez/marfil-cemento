"use client";

import type { RolUsuario } from "@/lib/api";
import { CambiarPasswordForm } from "./cambiar-password-form";
import { useUsuario } from "./sesion";

const fechaLarga = new Intl.DateTimeFormat("es-GT", { day: "numeric", month: "long", year: "numeric" });

const NOMBRE_ROL: Record<RolUsuario, string> = {
  admin: "Administrador",
  secretaria: "Secretaría",
  vendedor: "Ventas",
  caja: "Caja",
  bodeguero: "Bodega",
};

/** Iniciales para el círculo: primera letra de las dos primeras palabras. */
function iniciales(nombre: string) {
  return nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

export function MiCuenta() {
  const usuario = useUsuario();

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[22rem_minmax(0,28rem)] lg:items-start">
      <section className="flex flex-col gap-5 rounded-xl border border-stone-200 bg-white p-6 shadow-sm" aria-label="Tus datos">
        {!usuario ? (
          <p className="text-sm text-stone-500">Cargando…</p>
        ) : (
          <>
            <div className="flex items-center gap-4">
              <div
                aria-hidden
                className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-stone-800 text-lg font-semibold text-white"
              >
                {iniciales(usuario.nombre)}
              </div>
              <div className="min-w-0">
                <div className="truncate text-lg font-semibold">{usuario.nombre}</div>
                <span className="mt-0.5 inline-block rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-900">
                  {NOMBRE_ROL[usuario.rol]}
                </span>
              </div>
            </div>
            <dl className="flex flex-col gap-3 border-t border-stone-100 pt-4 text-sm">
              <div>
                <dt className="text-xs font-medium tracking-wide text-stone-500 uppercase">Correo</dt>
                <dd className="break-all">{usuario.email}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium tracking-wide text-stone-500 uppercase">Estado</dt>
                <dd className={usuario.activo ? "text-green-700" : "text-red-700"}>{usuario.activo ? "Activo" : "Inactivo"}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium tracking-wide text-stone-500 uppercase">Cuenta creada</dt>
                <dd>{fechaLarga.format(new Date(usuario.creadoEn))}</dd>
              </div>
            </dl>
            <p className="border-t border-stone-100 pt-4 text-xs text-stone-500">
              Para cambiar tu nombre, correo o rol, pídeselo a un administrador.
            </p>
          </>
        )}
      </section>

      <section className="rounded-xl border border-stone-200 bg-white p-6 shadow-sm" aria-labelledby="titulo-password">
        <h2 id="titulo-password" className="text-lg font-semibold">Cambiar contraseña</h2>
        <p className="mb-5 text-sm text-stone-500">Usa una que no uses en otros sitios.</p>
        <CambiarPasswordForm />
      </section>
    </div>
  );
}
