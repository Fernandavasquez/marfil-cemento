"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { textoUnidad, unidadesApi, type Unidad } from "@/lib/api";
import { useConfirmar } from "./confirmar-dialogo";
import { ExportarBoton } from "./exportar-boton";
import { reporteUnidades } from "@/lib/reportes";
import { useUsuario } from "./sesion";

export function UnidadesPanel() {
  const usuario = useUsuario();
  const puedeGestionar = usuario?.rol === "admin" || usuario?.rol === "secretaria";
  const puedeEliminar = usuario?.rol === "admin";
  const [confirmar, dialogo] = useConfirmar();

  const [unidades, setUnidades] = useState<Unidad[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exito, setExito] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [editando, setEditando] = useState<Unidad | null>(null);
  const [nombre, setNombre] = useState("");
  const [plural, setPlural] = useState("");

  const cargar = useCallback(async () => {
    try {
      setUnidades(await unidadesApi.listar());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al cargar las unidades");
    }
  }, []);

  useEffect(() => {
    let activo = true;
    unidadesApi
      .listar()
      .then((data) => {
        if (activo) setUnidades(data);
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
  }, []);

  function limpiar() {
    setEditando(null);
    setNombre("");
    setPlural("");
  }

  function empezarEdicion(c: Unidad) {
    setEditando(c);
    setNombre(c.nombre);
    setPlural(c.plural);
    setError(null);
    setExito(null);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Plural vacío: el sistema lo arma con el nombre.
    const datos = { nombre: nombre.trim(), plural: plural.trim() };
    setGuardando(true);
    try {
      if (editando) {
        await unidadesApi.actualizar(editando.id, datos);
        setExito(
          editando.nombre !== datos.nombre
            ? `"${editando.nombre}" ahora se llama "${datos.nombre}". El cambio se ve en toda la materia prima que la usa.`
            : `Unidad ${datos.nombre} actualizada.`,
        );
      } else {
        await unidadesApi.crear(datos);
        setExito(`Unidad ${datos.nombre} creada.`);
      }
      setError(null);
      limpiar();
      await cargar();
    } catch (e) {
      setExito(null);
      setError(e instanceof Error ? e.message : "Error al guardar");
    } finally {
      setGuardando(false);
    }
  }

  async function alternarActivo(c: Unidad) {
    const ok = await confirmar(
      c.activo
        ? {
            titulo: `Desactivar ${c.nombre}`,
            mensaje: "Ya no se podrá elegir para materia prima nueva. La materia prima que ya la tiene no cambia y puedes volver a activarla cuando quieras.",
            confirmar: "Desactivar",
          }
        : {
            titulo: `Activar ${c.nombre}`,
            mensaje: "Volverá a aparecer al registrar o editar materia prima.",
            confirmar: "Activar",
          },
    );
    if (!ok) return;
    try {
      await unidadesApi.actualizar(c.id, { activo: !c.activo });
      setError(null);
      setExito(`${c.nombre} ${c.activo ? "desactivada" : "activada"}.`);
      await cargar();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al actualizar");
    }
  }

  async function eliminar(c: Unidad) {
    const ok = await confirmar({
      titulo: `Eliminar la unidad ${c.nombre}`,
      mensaje: "Se borrará para siempre y no se puede deshacer. Si solo quieres ocultarla, mejor desactívala.",
      confirmar: "Eliminar",
      peligro: true,
    });
    if (!ok) return;
    try {
      await unidadesApi.eliminar(c.id);
      setError(null);
      setExito(`Unidad ${c.nombre} eliminada.`);
      if (editando?.id === c.id) limpiar();
      await cargar();
    } catch (e) {
      setExito(null);
      setError(e instanceof Error ? e.message : "Error al eliminar");
    }
  }

  const input =
    "w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm focus:border-stone-500 focus:outline-none";
  const etiqueta = "flex flex-col gap-1 text-xs font-medium text-stone-600";

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[22rem_1fr] lg:items-start">
      {dialogo}
      {puedeGestionar && (
        <section
          className={`rounded-xl border bg-white p-6 shadow-sm ${editando ? "border-amber-300 ring-2 ring-amber-100" : "border-stone-200"}`}
        >
          <h2 className="mb-4 text-lg font-semibold">
            {editando ? `Editar ${editando.nombre}` : "Nueva unidad"}
          </h2>
          <form onSubmit={onSubmit} className="flex flex-col gap-4">
            <label className={etiqueta}>
              Nombre
              <input value={nombre} onChange={(e) => setNombre(e.target.value)} required maxLength={40} placeholder="Ej. Quintal" className={input} />
            </label>
            <label className={etiqueta}>
              <span>
                Plural <span className="font-normal text-stone-400">(opcional)</span>
              </span>
              <input value={plural} onChange={(e) => setPlural(e.target.value)} maxLength={40} placeholder="Si lo dejas vacío, el sistema lo arma" className={input} />
              <span className="font-normal text-stone-500">Se usa al escribir cantidades: 1 saco, 5 sacos.</span>
            </label>
            <div className="flex gap-3">
              <button
                type="submit"
                disabled={guardando}
                className="flex-1 rounded-md bg-stone-800 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700 disabled:opacity-50"
              >
                {guardando ? "Guardando…" : editando ? "Guardar cambios" : "Crear unidad"}
              </button>
              {editando && (
                <button type="button" onClick={limpiar} className="rounded-md border border-stone-300 px-4 py-2 text-sm text-stone-700 hover:bg-stone-100">
                  Cancelar
                </button>
              )}
            </div>
          </form>
        </section>
      )}

      <section className="flex flex-col gap-3">
        {exito && (
          <p role="status" className="rounded-md border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">{exito}</p>
        )}
        {error && (
          <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
        )}

        <div className="flex justify-end">
          <ExportarBoton cantidad={unidades.length} reporte={() => reporteUnidades(unidades)} />
        </div>
        <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
              <tr>
                <th className="px-4 py-3">Unidad</th>
                <th className="px-4 py-3">Plural</th>
                <th className="px-4 py-3 max-xl:hidden">Ejemplo</th>
                <th className="px-4 py-3 text-right">Materia prima</th>
                <th className="px-4 py-3">Estado</th>
                {puedeGestionar && <th className="px-4 py-3" />}
              </tr>
            </thead>
            <tbody>
              {cargando ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-stone-500">Cargando…</td>
                </tr>
              ) : unidades.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-stone-500">Aún no hay unidades de medida.</td>
                </tr>
              ) : (
                unidades.map((c) => (
                  <tr key={c.id} className={`border-b border-stone-100 last:border-0 ${c.activo ? "" : "text-stone-400"} ${editando?.id === c.id ? "bg-amber-50" : ""}`}>
                    <td className="px-4 py-3 font-medium">{c.nombre}</td>
                    <td className="px-4 py-3 text-stone-600">{c.plural}</td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap text-stone-500 max-xl:hidden">
                      1 {textoUnidad(c, 1)} · 5 {textoUnidad(c, 5)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{c.totalProductos}</td>
                    <td className="px-4 py-3">
                      {c.activo ? (
                        <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800">Activa</span>
                      ) : (
                        <span className="rounded-full bg-stone-200 px-2 py-0.5 text-xs font-medium text-stone-600">Desactivada</span>
                      )}
                    </td>
                    {puedeGestionar && (
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="flex justify-end gap-3">
                          <button onClick={() => empezarEdicion(c)} className="text-xs font-medium text-stone-800 hover:underline">
                            Editar
                          </button>
                          <button onClick={() => alternarActivo(c)} className="text-xs text-stone-500 hover:underline">
                            {c.activo ? "Desactivar" : "Activar"}
                          </button>
                          {puedeEliminar && c.totalProductos === 0 && (
                            <button onClick={() => eliminar(c)} className="text-xs text-red-600 hover:underline">
                              Eliminar
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-stone-500">
          Una unidad que usa alguna materia prima no se puede eliminar: desactívala para que no aparezca al registrar materia prima nueva.
        </p>
      </section>
    </div>
  );
}
