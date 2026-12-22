"use client";

import { useEffect, useState } from "react";
import {
  inventarioApi,
  productosApi,
  TIPOS_MOVIMIENTO,
  esAnulacion,
  textoMovimiento,
  type MovimientoInventario,
  type Producto,
  type TipoMovimiento,
} from "@/lib/api";
import { formatoCantidad, formatoDia, hoyLocal } from "@/lib/formato";
import { detalleMovimiento, reporteMovimientos } from "@/lib/reportes";
import { ComboBuscar } from "./combo-buscar";
import { ExportarBoton } from "./exportar-boton";
import { useUsuario } from "./sesion";

const ESTILO_TIPO: Record<TipoMovimiento, string> = {
  compra: "bg-green-100 text-green-800",
  salida: "bg-sky-100 text-sky-800",
  ajuste: "bg-amber-100 text-amber-800",
};

/**
 * Se arma solo en el navegador, con la sesión ya cargada: los campos de fecha toman
 * el día de hoy, y eso no se puede calcular al generar la página en el servidor.
 */
export function MovimientosPanel() {
  const usuario = useUsuario();
  if (!usuario) return <p className="text-sm text-stone-500">Cargando…</p>;
  return <MovimientosPanelContenido />;
}

function MovimientosPanelContenido() {
  const [movimientos, setMovimientos] = useState<MovimientoInventario[]>([]);
  const [productos, setProductos] = useState<Producto[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [productoId, setProductoId] = useState("");
  const [tipo, setTipo] = useState<TipoMovimiento | "">("");
  const [desde, setDesde] = useState(() => `${hoyLocal().slice(0, 7)}-01`);
  const [hasta, setHasta] = useState("");

  useEffect(() => {
    let activo = true;
    productosApi
      .listar()
      .then((data) => {
        if (activo) setProductos(data);
      })
      .catch(() => undefined);
    return () => {
      activo = false;
    };
  }, []);

  useEffect(() => {
    let activo = true;
    inventarioApi
      .movimientos({ productoId, tipo: tipo || undefined, desde, hasta })
      .then((data) => {
        if (activo) {
          setMovimientos(data);
          setError(null);
        }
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
  }, [productoId, tipo, desde, hasta]);

  const filtros = [
    productoId ? `Materia prima: ${productos.find((p) => p.id === productoId)?.nombre ?? ""}` : "",
    tipo ? `Tipo: ${TIPOS_MOVIMIENTO.find((t) => t.valor === tipo)?.texto}` : "",
    desde || hasta ? `Fechas: ${desde ? formatoDia(desde) : "inicio"} a ${hasta ? formatoDia(hasta) : "hoy"}` : "",
  ].filter(Boolean);

  const input =
    "w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm focus:border-stone-500 focus:outline-none";
  const etiqueta = "flex flex-col gap-1 text-xs font-medium text-stone-600";

  return (
    <section className="flex flex-col gap-3">
      {error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      <div className="flex flex-wrap items-end gap-3">
        <label className={etiqueta}>
          Materia prima
          <div className="min-w-64">
            <ComboBuscar
              valor={productoId}
              onCambiar={setProductoId}
              ariaLabel="Filtrar por materia prima"
              opciones={[{ valor: "", texto: "Todas" }, ...productos.map((p) => ({ valor: p.id, texto: p.nombre, detalle: p.codigo }))]}
              className={input}
            />
          </div>
        </label>
        <label className={etiqueta}>
          Tipo
          <select value={tipo} onChange={(e) => setTipo(e.target.value as TipoMovimiento | "")} className={input}>
            <option value="">Todos</option>
            {TIPOS_MOVIMIENTO.map((t) => (
              <option key={t.valor} value={t.valor}>
                {t.texto}
              </option>
            ))}
          </select>
        </label>
        <label className={etiqueta}>
          Desde
          <input type="date" value={desde} max={hasta || undefined} onChange={(e) => setDesde(e.target.value)} className={input} />
        </label>
        <label className={etiqueta}>
          Hasta
          <input type="date" value={hasta} min={desde || undefined} onChange={(e) => setHasta(e.target.value)} className={input} />
        </label>
        <div className="ml-auto">
          <ExportarBoton cantidad={movimientos.length} reporte={() => reporteMovimientos(movimientos, filtros)} />
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
            <tr>
              <th className="px-4 py-3">Fecha</th>
              <th className="px-4 py-3">Materia prima</th>
              <th className="px-4 py-3">Tipo</th>
              <th className="px-4 py-3 max-md:hidden">Detalle</th>
              <th className="px-4 py-3 text-right">Entra</th>
              <th className="px-4 py-3 text-right">Sale</th>
              <th className="px-4 py-3 text-right">Existencia</th>
              <th className="px-4 py-3 max-md:hidden">Usuario</th>
            </tr>
          </thead>
          <tbody>
            {cargando ? (
              <tr>
                <td colSpan={8} className="px-4 py-6 text-center text-stone-500">Cargando…</td>
              </tr>
            ) : movimientos.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-6 text-center text-stone-500">No hay movimientos con estos filtros.</td>
              </tr>
            ) : (
              movimientos.map((m) => (
                <tr key={m.id} className="border-b border-stone-100 last:border-0">
                  <td className="px-4 py-3 whitespace-nowrap max-sm:px-2 max-sm:text-xs">{formatoDia(m.fecha)}</td>
                  <td className="px-4 py-3">{m.producto.nombre}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${esAnulacion(m) ? "bg-stone-200 text-stone-700" : ESTILO_TIPO[m.tipo]}`}>
                      {textoMovimiento(m)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-stone-600 max-md:hidden">{detalleMovimiento(m)}</td>
                  <td className="px-4 py-3 text-right font-medium tabular-nums text-green-700">{m.cantidad > 0 ? formatoCantidad(m.cantidad) : ""}</td>
                  <td className="px-4 py-3 text-right font-medium tabular-nums text-red-600">{m.cantidad < 0 ? formatoCantidad(-m.cantidad) : ""}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{formatoCantidad(m.stockResultante)}</td>
                  <td className="px-4 py-3 text-xs text-stone-600 max-md:hidden">{m.usuario?.nombre ?? "—"}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {movimientos.length === 500 && (
        <p className="text-xs text-stone-500">Se muestran los 500 más recientes: usa los filtros para ver otros.</p>
      )}
    </section>
  );
}
