"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import {
  productosApi,
  type NuevoProducto,
  type Producto,
  type UnidadMedida,
} from "@/lib/api";

const UNIDADES: UnidadMedida[] = ["saco", "unidad", "m3", "kg", "tonelada"];

const moneda = new Intl.NumberFormat("es", {
  style: "currency",
  currency: "USD",
});

export function ProductosPanel() {
  const [productos, setProductos] = useState<Producto[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const data = await productosApi.listar();
      setProductos(data);
      setError(null);
    } catch (e) {
      setError(
        e instanceof Error
          ? `No se pudo conectar con la API: ${e.message}`
          : "Error desconocido",
      );
    } finally {
      setCargando(false);
    }
  }, []);

  // Carga inicial: el estado se actualiza en callbacks de la promesa.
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

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const nuevo: NuevoProducto = {
      codigo: String(data.get("codigo")),
      nombre: String(data.get("nombre")),
      categoria: String(data.get("categoria") || "") || null,
      unidad: data.get("unidad") as UnidadMedida,
      precioCompra: Number(data.get("precioCompra")),
      precioVenta: Number(data.get("precioVenta")),
      stock: Number(data.get("stock")),
    };
    if (!nuevo.categoria) delete nuevo.categoria;

    setGuardando(true);
    try {
      await productosApi.crear(nuevo);
      form.reset();
      await cargar();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al guardar");
    } finally {
      setGuardando(false);
    }
  }

  async function eliminar(producto: Producto) {
    if (!confirm(`¿Eliminar "${producto.nombre}"?`)) return;
    try {
      await productosApi.eliminar(producto.id);
      await cargar();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al eliminar");
    }
  }

  const input =
    "rounded-md border border-stone-300 bg-white px-3 py-2 text-sm focus:border-stone-500 focus:outline-none";

  return (
    <div className="flex flex-col gap-8">
      <section className="rounded-xl border border-stone-200 bg-white p-6 shadow-sm">
        <h2 className="mb-4 text-lg font-semibold">Nuevo producto</h2>
        <form
          onSubmit={onSubmit}
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
        >
          <input name="codigo" placeholder="Código (ej. CEM-001)" required className={input} />
          <input name="nombre" placeholder="Nombre" required className={`${input} lg:col-span-2`} />
          <input name="categoria" placeholder="Categoría" className={input} />
          <select name="unidad" defaultValue="saco" className={input}>
            {UNIDADES.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
          <input name="precioCompra" type="number" min="0" step="0.01" placeholder="Precio compra" required className={input} />
          <input name="precioVenta" type="number" min="0" step="0.01" placeholder="Precio venta" required className={input} />
          <input name="stock" type="number" min="0" step="1" placeholder="Stock" defaultValue={0} required className={input} />
          <button
            type="submit"
            disabled={guardando}
            className="rounded-md bg-stone-800 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700 disabled:opacity-50 sm:col-span-2 lg:col-span-4"
          >
            {guardando ? "Guardando…" : "Agregar producto"}
          </button>
        </form>
      </section>

      {error && (
        <p className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <section className="overflow-x-auto rounded-xl border border-stone-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
            <tr>
              <th className="px-4 py-3">Código</th>
              <th className="px-4 py-3">Nombre</th>
              <th className="px-4 py-3">Categoría</th>
              <th className="px-4 py-3">Unidad</th>
              <th className="px-4 py-3 text-right">P. compra</th>
              <th className="px-4 py-3 text-right">P. venta</th>
              <th className="px-4 py-3 text-right">Stock</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {cargando ? (
              <tr>
                <td colSpan={8} className="px-4 py-6 text-center text-stone-500">
                  Cargando…
                </td>
              </tr>
            ) : productos.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-6 text-center text-stone-500">
                  Aún no hay productos registrados.
                </td>
              </tr>
            ) : (
              productos.map((p) => (
                <tr key={p.id} className="border-b border-stone-100 last:border-0">
                  <td className="px-4 py-3 font-mono">{p.codigo}</td>
                  <td className="px-4 py-3">{p.nombre}</td>
                  <td className="px-4 py-3">{p.categoria ?? "—"}</td>
                  <td className="px-4 py-3">{p.unidad}</td>
                  <td className="px-4 py-3 text-right">{moneda.format(p.precioCompra)}</td>
                  <td className="px-4 py-3 text-right">{moneda.format(p.precioVenta)}</td>
                  <td
                    className={`px-4 py-3 text-right font-medium ${
                      p.stock <= p.stockMinimo ? "text-red-600" : ""
                    }`}
                  >
                    {p.stock}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => eliminar(p)}
                      className="text-xs text-red-600 hover:underline"
                    >
                      Eliminar
                    </button>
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
