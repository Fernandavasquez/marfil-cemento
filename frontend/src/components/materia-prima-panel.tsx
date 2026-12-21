"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  categoriasApi,
  productosApi,
  unidadesApi,
  type Categoria,
  type DatosProducto,
  type Producto,
  type Unidad,
} from "@/lib/api";
import { formatoQuetzales } from "@/lib/formato";
import { CampoDinero } from "./campo-dinero";
import { AjustarExistenciaDialogo } from "./ajustar-existencia-dialogo";
import { useConfirmar } from "./confirmar-dialogo";
import { ExportarBoton } from "./exportar-boton";
import { MinimosDialogo } from "./minimos-dialogo";
import { reporteMateriaPrima } from "@/lib/reportes";
import { useUsuario } from "./sesion";

interface Formulario {
  nombre: string;
  categoriaId: string;
  unidadId: string;
  precioCompra: string;
  precioVenta: string;
  stockMinimo: string;
  descripcion: string;
}

const VACIO: Formulario = {
  nombre: "",
  categoriaId: "",
  unidadId: "",
  precioCompra: "",
  precioVenta: "",
  stockMinimo: "0",
  descripcion: "",
};

const aFormulario = (p: Producto): Formulario => ({
  nombre: p.nombre,
  categoriaId: p.categoria?.id ?? "",
  unidadId: p.unidad?.id ?? "",
  precioCompra: p.precioCompra.toFixed(2),
  precioVenta: p.precioVenta.toFixed(2),
  stockMinimo: String(p.stockMinimo),
  descripcion: p.descripcion ?? "",
});

/** Ganancia por unidad y porcentaje sobre el costo. */
function ganancia(costo: number, venta: number) {
  const monto = Math.round((venta - costo) * 100) / 100;
  const porcentaje = costo > 0 ? (monto / costo) * 100 : null;
  return { monto, porcentaje };
}

function TextoGanancia({ costo, venta }: { costo: number; venta: number }) {
  const { monto, porcentaje } = ganancia(costo, venta);
  const color = monto < 0 ? "text-red-600" : monto === 0 ? "text-stone-500" : "text-green-700";
  return (
    <span className={color}>
      {formatoQuetzales(monto)}
      {porcentaje !== null && ` (${porcentaje.toLocaleString("es-GT", { maximumFractionDigits: 1 })}%)`}
    </span>
  );
}

export function MateriaPrimaPanel() {
  const usuario = useUsuario();
  const [confirmar, dialogo] = useConfirmar();
  const puedeGestionar = usuario?.rol === "admin" || usuario?.rol === "secretaria";

  const [productos, setProductos] = useState<Producto[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [unidades, setUnidades] = useState<Unidad[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exito, setExito] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [form, setForm] = useState<Formulario>(VACIO);
  const [editando, setEditando] = useState<Producto | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [categoria, setCategoria] = useState("todas");
  const [verInactivas, setVerInactivas] = useState(false);
  const [ajustando, setAjustando] = useState<Producto | null>(null);
  const puedeAjustar = usuario?.rol === "admin";
  const [viendoMinimos, setViendoMinimos] = useState(false);

  const cargar = useCallback(async () => {
    try {
      setProductos(await productosApi.listar());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al cargar la materia prima");
    }
  }, []);

  useEffect(() => {
    let activo = true;
    categoriasApi
      .listar()
      .then((data) => {
        if (activo) setCategorias(data);
      })
      .catch(() => undefined);
    unidadesApi
      .listar()
      .then((data) => {
        if (activo) setUnidades(data);
      })
      .catch(() => undefined);
    return () => {
      activo = false;
    };
  }, []);

  useEffect(() => {
    let activo = true;
    productosApi
      .listar()
      .then((data) => {
        if (activo) setProductos(data);
      })
      .catch((e: Error) => {
        if (activo) setError(`No se pudo conectar con la API: ${e.message}`);
      })
      .finally(() => {
        if (activo) setCargando(false);
      });
    return () => {
      activo = false;
    };
  }, []);

  // En el formulario: las activas, más la actual si se está editando una que se desactivó.
  const categoriasFormulario = categorias.filter(
    (c) => c.activo || c.id === form.categoriaId,
  );
  const unidadesFormulario = unidades.filter((u) => u.activo || u.id === form.unidadId);

  const visibles = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    return productos.filter(
      (p) =>
        (verInactivas || p.activo) &&
        (categoria === "todas" || p.categoria?.id === categoria) &&
        (!texto || p.nombre.toLowerCase().includes(texto) || p.codigo.toLowerCase().includes(texto)),
    );
  }, [productos, busqueda, categoria, verInactivas]);

  const cambiar = <K extends keyof Formulario>(campo: K, valor: Formulario[K]) =>
    setForm((f) => ({ ...f, [campo]: valor }));

  function empezarEdicion(p: Producto) {
    setEditando(p);
    setForm(aFormulario(p));
    setError(null);
    setExito(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cancelarEdicion() {
    setEditando(null);
    setForm(VACIO);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const datos: DatosProducto = {
      nombre: form.nombre.trim(),
      categoriaId: form.categoriaId,
      unidadId: form.unidadId,
      precioCompra: Number(form.precioCompra),
      precioVenta: Number(form.precioVenta),
      stockMinimo: Number(form.stockMinimo || 0),
      descripcion: form.descripcion.trim() || undefined,
    };
    setGuardando(true);
    try {
      if (editando) {
        await productosApi.actualizar(editando.id, datos);
        setExito(`${editando.codigo} actualizada.`);
      } else {
        const creado = await productosApi.crear(datos);
        setExito(`${creado.nombre} registrada con el código ${creado.codigo}.`);
      }
      setError(null);
      setEditando(null);
      setForm(VACIO);
      await cargar();
    } catch (e) {
      setExito(null);
      setError(e instanceof Error ? e.message : "Error al guardar");
    } finally {
      setGuardando(false);
    }
  }

  async function alternarActivo(p: Producto) {
    const accion = p.activo ? "Desactivar" : "Activar";
    const ok = await confirmar({
      titulo: `${accion} ${p.nombre}`,
      mensaje: p.activo
        ? "Dejará de aparecer en notas de entrada y salidas nuevas. Su historial y su existencia se conservan, y puedes activarla de nuevo cuando quieras."
        : "Volverá a aparecer en notas de entrada y salidas.",
      confirmar: accion,
    });
    if (!ok) return;
    try {
      await productosApi.actualizar(p.id, { activo: !p.activo });
      setError(null);
      setExito(`${p.nombre} ${p.activo ? "desactivada" : "activada"}.`);
      await cargar();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al actualizar");
    }
  }

  const input =
    "w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm focus:border-stone-500 focus:outline-none";
  const etiqueta = "flex flex-col gap-1 text-xs font-medium text-stone-600";
  const costo = Number(form.precioCompra);
  const venta = Number(form.precioVenta);
  const hayPrecios = form.precioCompra !== "" && form.precioVenta !== "";

  return (
    <div className="flex flex-col gap-8">
      {dialogo}
      {viendoMinimos && (
        <MinimosDialogo
          productos={productos}
          puedeEditar={puedeGestionar}
          onCerrar={() => setViendoMinimos(false)}
          onGuardado={(mensaje) => {
            setViendoMinimos(false);
            setError(null);
            setExito(mensaje);
            void cargar();
          }}
        />
      )}
      {ajustando && (
        <AjustarExistenciaDialogo
          producto={ajustando}
          onCerrar={() => setAjustando(null)}
          onAjustado={(mensaje) => {
            setAjustando(null);
            setError(null);
            setExito(mensaje);
            void cargar();
          }}
        />
      )}
      {puedeGestionar && (
        <section
          className={`rounded-xl border bg-white p-6 shadow-sm ${editando ? "border-amber-300 ring-2 ring-amber-100" : "border-stone-200"}`}
        >
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-semibold">
              {editando ? `Editar ${editando.codigo}` : "Nueva materia prima"}
            </h2>
            <span className="text-sm text-stone-500">
              {editando ? "El código no cambia" : "El código se asigna automáticamente"}
            </span>
          </div>

          <form onSubmit={onSubmit} className="flex flex-col gap-5">
            <fieldset className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-stone-500">Datos</legend>
              <label className={`${etiqueta} sm:col-span-2`}>
                Nombre
                <input value={form.nombre} onChange={(e) => cambiar("nombre", e.target.value)} required maxLength={150} placeholder="CEMENTO UGC ENVASADO/BOLSA DE 42.5 KG" className={input} />
              </label>
              <label className={etiqueta}>
                <span className="flex items-baseline justify-between">
                  Categoría
                  <Link href="/categorias" className="font-normal text-stone-500 hover:underline">
                    Administrar
                  </Link>
                </span>
                <select value={form.categoriaId} onChange={(e) => cambiar("categoriaId", e.target.value)} required className={input}>
                  <option value="" disabled>
                    {categorias.length ? "Selecciona una categoría" : "Primero crea categorías"}
                  </option>
                  {categoriasFormulario.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre}
                      {c.activo ? "" : " (desactivada)"}
                    </option>
                  ))}
                </select>
              </label>
              <label className={etiqueta}>
                <span className="flex items-baseline justify-between">
                  Unidad de medida
                  <Link href="/unidades" className="font-normal text-stone-500 hover:underline">
                    Administrar
                  </Link>
                </span>
                <select value={form.unidadId} onChange={(e) => cambiar("unidadId", e.target.value)} required className={input}>
                  <option value="" disabled>
                    {unidades.length ? "Selecciona una unidad" : "Primero crea unidades"}
                  </option>
                  {unidadesFormulario.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.nombre}
                      {u.activo ? "" : " (desactivada)"}
                    </option>
                  ))}
                </select>
              </label>
              <label className={`${etiqueta} sm:col-span-2 lg:col-span-4`}>
                Descripción (opcional)
                <input value={form.descripcion} onChange={(e) => cambiar("descripcion", e.target.value)} maxLength={500} placeholder="Cemento Portland tipo UGC" className={input} />
              </label>
            </fieldset>

            <fieldset className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-stone-500">Precios e inventario</legend>
              <label className={etiqueta}>
                Precio costo
                <CampoDinero required value={form.precioCompra} onChange={(v) => cambiar("precioCompra", v)} placeholder="74.48" className={input} />
              </label>
              <label className={etiqueta}>
                Precio venta
                <CampoDinero required value={form.precioVenta} onChange={(v) => cambiar("precioVenta", v)} placeholder="82.00" className={input} />
              </label>
              <div className={etiqueta}>
                Ganancia por unidad
                <div className="rounded-md border border-stone-200 bg-stone-50 px-3 py-2 text-sm font-semibold">
                  {hayPrecios ? <TextoGanancia costo={costo} venta={venta} /> : <span className="text-stone-400">—</span>}
                </div>
              </div>
              <label className={etiqueta}>
                Stock mínimo (alerta)
                <input type="number" min="0" step="1" value={form.stockMinimo} onChange={(e) => cambiar("stockMinimo", e.target.value)} className={input} />
              </label>
            </fieldset>

            {hayPrecios && venta < costo && (
              <p className="text-sm text-amber-700">Atención: el precio de venta es menor que el costo.</p>
            )}

            <div className="flex flex-wrap gap-3">
              <button
                type="submit"
                disabled={guardando}
                className="rounded-md bg-stone-800 px-5 py-2 text-sm font-medium text-white hover:bg-stone-700 disabled:opacity-50"
              >
                {guardando ? "Guardando…" : editando ? "Guardar cambios" : "Registrar materia prima"}
              </button>
              {editando && (
                <button type="button" onClick={cancelarEdicion} className="rounded-md border border-stone-300 px-5 py-2 text-sm text-stone-700 hover:bg-stone-100">
                  Cancelar
                </button>
              )}
            </div>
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
          <label className="flex flex-col gap-1 text-xs font-medium text-stone-600">
            Buscar
            <input type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Nombre o código" className={`${input} w-64`} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-stone-600">
            Categoría
            <select value={categoria} onChange={(e) => setCategoria(e.target.value)} className={`${input} w-48`}>
              <option value="todas">Todas</option>
              {categorias.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 pb-2 text-sm text-stone-700">
            <input type="checkbox" checked={verInactivas} onChange={(e) => setVerInactivas(e.target.checked)} />
            Ver desactivadas
          </label>
          <p className="ml-auto pb-2 text-sm text-stone-600">
            {visibles.length} de {productos.length}
          </p>
          <button
            type="button"
            onClick={() => setViendoMinimos(true)}
            className="rounded-md border border-stone-300 bg-white px-4 py-2 text-sm text-stone-700 hover:bg-stone-100"
          >
            Mínimos y por pedir
          </button>
          <ExportarBoton
            cantidad={visibles.length}
            reporte={() =>
              reporteMateriaPrima(visibles, [
                ...(busqueda.trim() ? [`Búsqueda: "${busqueda.trim()}"`] : []),
                ...(categoria !== "todas" ? [`Categoría: ${categorias.find((c) => c.id === categoria)?.nombre ?? ""}`] : []),
                verInactivas ? "Incluye desactivadas" : "Solo activas",
              ])
            }
          />
        </div>

        <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
              <tr>
                <th className="px-4 py-3">Código</th>
                <th className="px-4 py-3">Nombre</th>
                <th className="px-4 py-3">Categoría</th>
                <th className="px-4 py-3">Unidad</th>
                <th className="px-4 py-3 text-right">P. costo</th>
                <th className="px-4 py-3 text-right">P. venta</th>
                <th className="px-4 py-3 text-right">Ganancia</th>
                <th className="px-4 py-3 text-right">Stock</th>
                {puedeGestionar && <th className="px-4 py-3" />}
              </tr>
            </thead>
            <tbody>
              {cargando ? (
                <tr>
                  <td colSpan={9} className="px-4 py-6 text-center text-stone-500">Cargando…</td>
                </tr>
              ) : visibles.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-6 text-center text-stone-500">
                    {productos.length === 0 ? "Aún no hay materia prima registrada." : "Nada coincide con la búsqueda."}
                  </td>
                </tr>
              ) : (
                visibles.map((p) => (
                  <tr key={p.id} className={`border-b border-stone-100 last:border-0 ${p.activo ? "" : "bg-stone-50 text-stone-400"} ${editando?.id === p.id ? "bg-amber-50" : ""}`}>
                    <td className="px-4 py-3 font-mono">{p.codigo}</td>
                    <td className="px-4 py-3">
                      {p.nombre}
                      {!p.activo && <span className="ml-2 rounded bg-stone-200 px-1.5 py-0.5 text-xs text-stone-600">Desactivada</span>}
                    </td>
                    <td className="px-4 py-3">{p.categoria?.nombre ?? "—"}</td>
                    <td className="px-4 py-3">{p.unidad?.nombre ?? "—"}</td>
                    <td className="px-4 py-3 text-right">{formatoQuetzales(p.precioCompra)}</td>
                    <td className="px-4 py-3 text-right">{formatoQuetzales(p.precioVenta)}</td>
                    <td className="px-4 py-3 text-right"><TextoGanancia costo={p.precioCompra} venta={p.precioVenta} /></td>
                    <td className={`px-4 py-3 text-right font-medium ${p.activo && p.stock <= p.stockMinimo ? "text-red-600" : ""}`}>
                      {p.stock.toLocaleString("es-GT")}
                    </td>
                    {puedeGestionar && (
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="flex justify-end gap-3">
                          <button onClick={() => empezarEdicion(p)} className="text-xs font-medium text-stone-800 hover:underline">
                            Editar
                          </button>
                          {puedeAjustar && (
                            <button onClick={() => setAjustando(p)} className="text-xs text-stone-700 hover:underline">
                              Ajustar existencia
                            </button>
                          )}
                          <button onClick={() => alternarActivo(p)} className="text-xs text-stone-500 hover:underline">
                            {p.activo ? "Desactivar" : "Activar"}
                          </button>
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
