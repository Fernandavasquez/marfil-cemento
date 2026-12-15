"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { clientesApi, type Cliente, type RolUsuario } from "@/lib/api";
import { formatoNit, nitValido } from "@/lib/formato";
import { reporteClientes } from "@/lib/reportes";
import { useConfirmar } from "./confirmar-dialogo";
import { ExportarBoton } from "./exportar-boton";
import { useUsuario } from "./sesion";

const GESTIONAN: RolUsuario[] = ["admin", "secretaria", "vendedor", "caja"];

/** Sin acentos ni mayúsculas, para buscar "perez" y encontrar "Pérez". */
const simple = (texto: string) =>
  texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Un cliente nuevo empieza como consumidor final (C/F); se cambia si tiene NIT. */
const VACIO = { nombre: "", nit: "C/F", telefono: "", direccion: "" };

export function ClientesPanel() {
  const usuario = useUsuario();
  const puedeGestionar = !!usuario && GESTIONAN.includes(usuario.rol);
  const puedeEliminar = usuario?.rol === "admin";
  const [confirmar, dialogo] = useConfirmar();

  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exito, setExito] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [editando, setEditando] = useState<Cliente | null>(null);
  const [datos, setDatos] = useState(VACIO);
  const [buscar, setBuscar] = useState("");
  const [verInactivos, setVerInactivos] = useState(false);
  /** El aviso del NIT se muestra al salir del campo o al intentar guardar, no mientras se empieza a escribir. */
  const [revisarNit, setRevisarNit] = useState(false);

  const cargar = useCallback(async () => {
    try {
      setClientes(await clientesApi.listar());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al cargar los clientes");
    }
  }, []);

  useEffect(() => {
    let activo = true;
    clientesApi
      .listar()
      .then((data) => {
        if (activo) setClientes(data);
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

  const visibles = useMemo(() => {
    const q = simple(buscar.trim());
    const qNit = buscar.toUpperCase().replace(/[\s.-]/g, "");
    return clientes.filter(
      (c) =>
        (verInactivos || c.activo) &&
        (!q || simple(c.nombre).includes(q) || (qNit && c.nit.includes(qNit)) || (c.telefono ?? "").includes(buscar.trim())),
    );
  }, [clientes, buscar, verInactivos]);

  const cambiar = (campo: keyof typeof VACIO) => (e: { target: { value: string } }) =>
    setDatos((d) => ({ ...d, [campo]: e.target.value }));

  function limpiar() {
    setEditando(null);
    setDatos(VACIO);
    setRevisarNit(false);
  }

  function empezarEdicion(c: Cliente) {
    setEditando(c);
    setRevisarNit(false);
    setDatos({ nombre: c.nombre, nit: formatoNit(c.nit), telefono: c.telefono ?? "", direccion: c.direccion ?? "" });
    setError(null);
    setExito(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // NIT vacío = consumidor final.
    const nit = datos.nit.trim() === "" ? "C/F" : datos.nit;
    if (!nitValido(nit)) {
      setRevisarNit(true);
      document.getElementById("cliente-nit")?.focus();
      return;
    }
    setGuardando(true);
    try {
      if (editando) {
        await clientesApi.actualizar(editando.id, { ...datos, nit });
        setExito(`Cliente ${datos.nombre.trim()} actualizado.`);
      } else {
        await clientesApi.crear({ ...datos, nit });
        setExito(`Cliente ${datos.nombre.trim()} agregado.`);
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

  async function alternarActivo(c: Cliente) {
    const ok = await confirmar(
      c.activo
        ? {
            titulo: `Desactivar a ${c.nombre}`,
            mensaje: "Ya no aparecerá al registrar salidas o facturas. Su historial se conserva y puedes volver a activarlo.",
            confirmar: "Desactivar",
          }
        : {
            titulo: `Activar a ${c.nombre}`,
            mensaje: "Volverá a aparecer al registrar salidas y facturas.",
            confirmar: "Activar",
          },
    );
    if (!ok) return;
    try {
      await clientesApi.actualizar(c.id, { activo: !c.activo });
      setError(null);
      setExito(`${c.nombre} ${c.activo ? "desactivado" : "activado"}.`);
      await cargar();
    } catch (e) {
      setExito(null);
      setError(e instanceof Error ? e.message : "Error al actualizar");
    }
  }

  async function eliminar(c: Cliente) {
    const ok = await confirmar({
      titulo: `Eliminar a ${c.nombre}`,
      mensaje: "Se borrará para siempre y no se puede deshacer. Si ya tiene salidas o facturas no se podrá eliminar: desactívalo en su lugar.",
      confirmar: "Eliminar",
      peligro: true,
    });
    if (!ok) return;
    try {
      await clientesApi.eliminar(c.id);
      setError(null);
      setExito(`Cliente ${c.nombre} eliminado.`);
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
  const inactivos = clientes.filter((c) => !c.activo).length;
  const nitMalo = revisarNit && !nitValido(datos.nit);

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[22rem_1fr] lg:items-start">
      {dialogo}
      {puedeGestionar && (
        <section
          className={`rounded-xl border bg-white p-6 shadow-sm ${editando ? "border-amber-300 ring-2 ring-amber-100" : "border-stone-200"}`}
        >
          <h2 className="mb-4 text-lg font-semibold">{editando ? `Editar ${editando.nombre}` : "Nuevo cliente"}</h2>
          <form onSubmit={onSubmit} className="flex flex-col gap-4">
            <label className={etiqueta}>
              Nombre
              <input value={datos.nombre} onChange={cambiar("nombre")} required maxLength={120} placeholder="Ej. Ferretería López" className={input} />
            </label>
            <label className={etiqueta}>
              <span className="flex items-center justify-between">
                NIT
                {datos.nit.toUpperCase().replace(/[\s.]/g, "") !== "C/F" && (
                  <button
                    type="button"
                    onClick={() => {
                      setDatos((d) => ({ ...d, nit: "C/F" }));
                      setRevisarNit(false);
                    }}
                    className="font-normal text-stone-600 underline hover:text-stone-900"
                  >
                    Usar C/F
                  </button>
                )}
              </span>
              <input
                id="cliente-nit"
                value={datos.nit}
                onChange={cambiar("nit")}
                onBlur={() => setRevisarNit(datos.nit.trim() !== "")}
                onFocus={(e) => e.target.select()}
                maxLength={20}
                placeholder="1234567-9 o C/F"
                autoComplete="off"
                aria-invalid={nitMalo}
                aria-describedby="cliente-nit-ayuda"
                className={`${input} uppercase ${nitMalo ? "border-red-400 focus:border-red-500" : ""}`}
              />
              <span id="cliente-nit-ayuda" className={`font-normal ${nitMalo ? "text-red-600" : "text-stone-400"}`}>
                {nitMalo
                  ? "El NIT solo puede tener números, con una K opcional al final (o C/F)."
                  : "Viene con C/F (consumidor final). Si el cliente tiene NIT, escríbelo encima, con o sin guion."}
              </span>
            </label>
            <label className={etiqueta}>
              <span>
                Teléfono <span className="font-normal text-stone-400">(opcional)</span>
              </span>
              <input value={datos.telefono} onChange={cambiar("telefono")} type="tel" maxLength={20} placeholder="5555-1234" className={input} />
            </label>
            <label className={etiqueta}>
              <span>
                Dirección <span className="font-normal text-stone-400">(opcional)</span>
              </span>
              <textarea value={datos.direccion} onChange={cambiar("direccion")} maxLength={200} rows={2} placeholder="Para entregas" className={input} />
            </label>
            <div className="flex gap-3">
              <button
                type="submit"
                disabled={guardando}
                className="flex-1 rounded-md bg-stone-800 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700 disabled:opacity-50"
              >
                {guardando ? "Guardando…" : editando ? "Guardar cambios" : "Agregar cliente"}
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

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="search"
            value={buscar}
            onChange={(e) => setBuscar(e.target.value)}
            placeholder="Buscar por nombre, NIT o teléfono"
            aria-label="Buscar cliente"
            className={`${input} max-w-sm flex-1`}
          />
          {inactivos > 0 && (
            <label className="flex items-center gap-2 text-sm text-stone-600">
              <input type="checkbox" checked={verInactivos} onChange={(e) => setVerInactivos(e.target.checked)} />
              Ver desactivados ({inactivos})
            </label>
          )}
          <div className="ml-auto">
            <ExportarBoton cantidad={visibles.length} reporte={() => reporteClientes(visibles)} />
          </div>
        </div>
        <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
              <tr>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">NIT</th>
                <th className="px-4 py-3">Teléfono</th>
                <th className="px-4 py-3">Estado</th>
                {puedeGestionar && <th className="px-4 py-3" />}
              </tr>
            </thead>
            <tbody>
              {cargando ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-stone-500">Cargando…</td>
                </tr>
              ) : visibles.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-stone-500">
                    {clientes.length === 0 ? "Aún no hay clientes registrados." : "Ningún cliente coincide con la búsqueda."}
                  </td>
                </tr>
              ) : (
                visibles.map((c) => (
                  <tr
                    key={c.id}
                    className={`border-b border-stone-100 last:border-0 ${c.activo ? "" : "text-stone-400"} ${editando?.id === c.id ? "bg-amber-50" : ""}`}
                  >
                    <td className="px-4 py-3">
                      <div className="font-medium">{c.nombre}</div>
                      {c.direccion && <div className="text-xs text-stone-500">{c.direccion}</div>}
                    </td>
                    <td className="px-4 py-3 font-mono whitespace-nowrap">{formatoNit(c.nit)}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{c.telefono ?? "—"}</td>
                    <td className="px-4 py-3">
                      {c.activo ? (
                        <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800">Activo</span>
                      ) : (
                        <span className="rounded-full bg-stone-200 px-2 py-0.5 text-xs font-medium text-stone-600">Desactivado</span>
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
                          {puedeEliminar && (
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
      </section>
    </div>
  );
}
