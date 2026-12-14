"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { ApiError, ROLES, usuariosApi, type RolUsuario, type Usuario } from "@/lib/api";
import { useConfirmar } from "./confirmar-dialogo";
import { useUsuario } from "./sesion";

export function UsuariosPanel() {
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [exito, setExito] = useState<string | null>(null);
  const yo = useUsuario();
  const [confirmar, dialogo] = useConfirmar();

  const mensaje = (e: unknown) =>
    e instanceof ApiError && e.status === 403
      ? "Solo un administrador puede gestionar usuarios."
      : e instanceof Error
        ? e.message
        : "Error desconocido";

  const cargar = useCallback(async () => {
    try {
      setUsuarios(await usuariosApi.listar());
      setError(null);
    } catch (e) {
      setError(mensaje(e));
    }
  }, []);

  useEffect(() => {
    let activo = true;
    usuariosApi
      .listar()
      .then((data) => {
        if (activo) setUsuarios(data);
      })
      .catch((e) => {
        if (activo) setError(mensaje(e));
      })
      .finally(() => {
        if (activo) setCargando(false);
      });
    return () => {
      activo = false;
    };
  }, []);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setGuardando(true);
    try {
      await usuariosApi.crear({
        nombre: String(data.get("nombre")),
        email: String(data.get("email")),
        password: String(data.get("password")),
        rol: data.get("rol") as RolUsuario,
      });
      form.reset();
      await cargar();
    } catch (e) {
      setError(mensaje(e));
    } finally {
      setGuardando(false);
    }
  }

  async function alternarActivo(u: Usuario) {
    try {
      await usuariosApi.actualizar(u.id, { activo: !u.activo });
      await cargar();
    } catch (e) {
      setError(mensaje(e));
    }
  }

  async function eliminar(u: Usuario) {
    const ok = await confirmar({
      titulo: `Eliminar a ${u.nombre}`,
      mensaje: (
        <>
          Se borrará la cuenta <strong>{u.email}</strong> y ya no podrá entrar. No se puede deshacer. Si
          esta persona ya registró, liberó o facturó pedidos, el sistema no la eliminará: desactívala en
          su lugar.
        </>
      ),
      confirmar: "Eliminar",
      peligro: true,
    });
    if (!ok) return;
    try {
      await usuariosApi.eliminar(u.id);
      setError(null);
      setExito(`Usuario ${u.nombre} eliminado.`);
      await cargar();
    } catch (e) {
      setExito(null);
      setError(mensaje(e));
    }
  }

  const input =
    "rounded-md border border-stone-300 bg-white px-3 py-2 text-sm focus:border-stone-500 focus:outline-none";

  return (
    <div className="flex flex-col gap-8">
      {dialogo}
      <section className="rounded-xl border border-stone-200 bg-white p-6 shadow-sm">
        <h2 className="mb-4 text-lg font-semibold">Nuevo usuario</h2>
        <form onSubmit={onSubmit} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <input name="nombre" placeholder="Nombre" required className={input} />
          <input name="email" type="email" placeholder="Correo" required className={input} />
          <input name="password" type="password" placeholder="Contraseña (mín. 8)" minLength={8} required className={input} autoComplete="new-password" />
          <select name="rol" defaultValue="vendedor" className={input}>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={guardando}
            className="rounded-md bg-stone-800 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700 disabled:opacity-50 sm:col-span-2 lg:col-span-4"
          >
            {guardando ? "Guardando…" : "Crear usuario"}
          </button>
        </form>
      </section>

      {exito && (
        <p role="status" className="rounded-md border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">{exito}</p>
      )}
      {error && (
        <p className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <section className="overflow-x-auto rounded-xl border border-stone-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
            <tr>
              <th className="px-4 py-3">Nombre</th>
              <th className="px-4 py-3">Correo</th>
              <th className="px-4 py-3">Rol</th>
              <th className="px-4 py-3">Estado</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {cargando ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-stone-500">Cargando…</td>
              </tr>
            ) : (
              usuarios.map((u) => (
                <tr key={u.id} className="border-b border-stone-100 last:border-0">
                  <td className="px-4 py-3">{u.nombre}</td>
                  <td className="px-4 py-3">{u.email}</td>
                  <td className="px-4 py-3">{u.rol}</td>
                  <td className="px-4 py-3">
                    <span className={u.activo ? "text-green-700" : "text-stone-400"}>
                      {u.activo ? "Activo" : "Inactivo"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <div className="flex justify-end gap-3">
                      <button onClick={() => alternarActivo(u)} className="text-xs text-stone-700 hover:underline">
                        {u.activo ? "Desactivar" : "Activar"}
                      </button>
                      {u.id !== yo?.id && (
                        <button onClick={() => eliminar(u)} className="text-xs text-red-600 hover:underline">
                          Eliminar
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
