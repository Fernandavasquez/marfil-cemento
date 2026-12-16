"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { notasEntradaApi, productosApi, type Producto } from "@/lib/api";
import type { Reporte } from "@/lib/exportar";
import { formatoCantidad } from "@/lib/formato";
import { ExportarBoton } from "./exportar-boton";

interface Fila {
  p: Producto;
  porRecoger: number;
  minimo: number;
  /** Lo que falta para llegar al mínimo, contando lo que ya está por recoger. */
  pedir: number;
  estado: "sin" | "bajo" | "ok" | "sin-minimo";
}

const ESTADO: Record<Fila["estado"], { texto: string; clase: string }> = {
  sin: { texto: "Sin existencia", clase: "bg-red-100 text-red-800" },
  bajo: { texto: "Bajo el mínimo", clase: "bg-amber-100 text-amber-900" },
  ok: { texto: "Bien", clase: "bg-green-100 text-green-800" },
  "sin-minimo": { texto: "Sin mínimo", clase: "bg-stone-100 text-stone-600" },
};

/**
 * Mínimos de todas las materias primas en una tabla, y lo que conviene pedir:
 * mínimo − existencia − lo que ya está por recoger.
 */
export function MinimosDialogo({
  productos,
  puedeEditar,
  onCerrar,
  onGuardado,
}: {
  productos: Producto[];
  puedeEditar: boolean;
  onCerrar: () => void;
  onGuardado: (mensaje: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [porRecoger, setPorRecoger] = useState<Map<string, number> | null>(null);
  const [cambios, setCambios] = useState<Record<string, string>>({});
  const [soloPedir, setSoloPedir] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  useEffect(() => {
    let activo = true;
    notasEntradaApi
      .listar({ estado: "pendiente" })
      .then((notas) => {
        const m = new Map<string, number>();
        for (const n of notas) for (const l of n.lineas) m.set(l.producto.id, (m.get(l.producto.id) ?? 0) + l.cantidad);
        if (activo) setPorRecoger(m);
      })
      // Sin permiso para ver pedidos: se calcula sin lo que está por recoger.
      .catch(() => activo && setPorRecoger(new Map()));
    return () => {
      activo = false;
    };
  }, []);

  const filas = useMemo<Fila[]>(
    () =>
      productos
        .filter((p) => p.activo)
        .map((p) => {
          const texto = cambios[p.id];
          const minimo = texto === undefined ? p.stockMinimo : Number(texto || 0);
          const recoger = porRecoger?.get(p.id) ?? 0;
          const pedir = Math.max(0, minimo - p.stock - recoger);
          const estado: Fila["estado"] = p.stock <= 0 ? "sin" : minimo <= 0 ? "sin-minimo" : p.stock <= minimo ? "bajo" : "ok";
          return { p, porRecoger: recoger, minimo, pedir, estado };
        }),
    [productos, cambios, porRecoger],
  );
  const visibles = soloPedir ? filas.filter((f) => f.pedir > 0) : filas;
  const porPedir = filas.filter((f) => f.pedir > 0).length;
  const modificados = filas.filter((f) => cambios[f.p.id] !== undefined && f.minimo !== f.p.stockMinimo);
  const invalido = Object.values(cambios).some((v) => v !== "" && (!/^\d+$/.test(v) || Number(v) > 10_000_000));

  async function guardar() {
    setGuardando(true);
    setError(null);
    try {
      await productosApi.guardarMinimos(modificados.map((f) => ({ productoId: f.p.id, stockMinimo: f.minimo })));
      onGuardado(`Mínimos guardados: ${modificados.length} materia${modificados.length === 1 ? "" : "s"} prima${modificados.length === 1 ? "" : "s"}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudieron guardar los mínimos");
      setGuardando(false);
    }
  }

  const reporte = (): Reporte<Fila> => ({
    titulo: soloPedir ? "Lista para pedir" : "Mínimos y por pedir",
    archivo: soloPedir ? "lista-para-pedir" : "minimos-y-por-pedir",
    filtros: ["Por pedir = mínimo − existencia − lo que está por recoger"],
    excel: {
      filas: visibles,
      columnas: [
        { titulo: "Código", valor: (f) => f.p.codigo, ancho: 10 },
        { titulo: "Materia prima", valor: (f) => f.p.nombre, ancho: 30 },
        { titulo: "Categoría", valor: (f) => f.p.categoria?.nombre, ancho: 18 },
        { titulo: "Existencia", valor: (f) => f.p.stock, tipo: "numero", ancho: 12 },
        { titulo: "Por recoger", valor: (f) => f.porRecoger, tipo: "numero", ancho: 12 },
        { titulo: "Mínimo", valor: (f) => f.minimo, tipo: "numero", ancho: 10 },
        { titulo: "Por pedir", valor: (f) => f.pedir || null, tipo: "numero", ancho: 12, total: true },
        { titulo: "Estado", valor: (f) => ESTADO[f.estado].texto, ancho: 15 },
      ],
    },
  });

  const celda = "px-3 py-2 text-right tabular-nums";

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onCerrar();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCerrar();
      }}
      aria-label="Mínimos y por pedir"
      className="m-auto flex max-h-[92vh] w-[calc(100%-2rem)] max-w-5xl flex-col rounded-xl border border-stone-200 bg-white p-0 text-stone-900 shadow-xl backdrop:bg-stone-900/50"
    >
      <div className="flex flex-wrap items-center gap-3 border-b border-stone-200 px-5 py-4">
        <div className="mr-auto">
          <h2 className="text-lg font-semibold">Mínimos y por pedir</h2>
          <p className="text-xs text-stone-500">
            Por pedir = mínimo − existencia − lo que ya está por recoger. {porPedir > 0 ? `${porPedir} hay que pedir.` : "No hace falta pedir nada."}
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm text-stone-700">
          <input type="checkbox" checked={soloPedir} onChange={(e) => setSoloPedir(e.target.checked)} />
          Solo lo que hay que pedir
        </label>
        <ExportarBoton cantidad={visibles.length} reporte={reporte} />
      </div>

      <div className="flex-1 overflow-auto">
        <table className="w-full text-sm">
          <thead className="sticky top-0 border-b border-stone-200 bg-stone-50 text-left text-stone-600">
            <tr>
              <th className="px-3 py-2">Materia prima</th>
              <th className="px-3 py-2 text-right">Existencia</th>
              <th className="px-3 py-2 text-right">Por recoger</th>
              <th className="px-3 py-2 text-right">Mínimo</th>
              <th className="px-3 py-2 text-right">Por pedir</th>
              <th className="px-3 py-2">Estado</th>
            </tr>
          </thead>
          <tbody>
            {visibles.length === 0 && (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center text-stone-500">Nada que pedir.</td>
              </tr>
            )}
            {visibles.map((f) => {
              const texto = cambios[f.p.id] ?? String(f.p.stockMinimo);
              const cambiado = cambios[f.p.id] !== undefined && f.minimo !== f.p.stockMinimo;
              return (
                <tr key={f.p.id} className="border-b border-stone-100">
                  <td className="px-3 py-2">
                    <div className="font-medium">{f.p.nombre}</div>
                    <div className="text-xs text-stone-500">
                      {f.p.codigo}
                      {f.p.categoria ? ` · ${f.p.categoria.nombre}` : ""}
                    </div>
                  </td>
                  <td className={`${celda} ${f.p.stock <= 0 ? "text-red-700" : ""}`}>{formatoCantidad(f.p.stock)}</td>
                  <td className={`${celda} text-stone-600`}>{porRecoger ? (f.porRecoger ? formatoCantidad(f.porRecoger) : "—") : "…"}</td>
                  <td className={celda}>
                    {puedeEditar ? (
                      <input
                        inputMode="numeric"
                        aria-label={`Mínimo de ${f.p.nombre}`}
                        value={texto}
                        onChange={(e) => setCambios((c) => ({ ...c, [f.p.id]: e.target.value.replace(/[^\d]/g, "") }))}
                        className={`w-24 rounded-md border px-2 py-1 text-right tabular-nums focus:outline-none ${cambiado ? "border-amber-400 bg-amber-50" : "border-stone-300"}`}
                      />
                    ) : (
                      formatoCantidad(f.minimo)
                    )}
                  </td>
                  <td className={`${celda} font-semibold ${f.pedir > 0 ? "text-amber-800" : "text-stone-300"}`}>{f.pedir > 0 ? formatoCantidad(f.pedir) : "—"}</td>
                  <td className="px-3 py-2">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${ESTADO[f.estado].clase}`}>{ESTADO[f.estado].texto}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-stone-200 px-5 py-3">
        {error && <p role="alert" className="mr-auto text-sm text-red-700">{error}</p>}
        {puedeEditar && modificados.length > 0 && !error && (
          <p className="mr-auto text-sm text-amber-800">
            {modificados.length} mínimo{modificados.length === 1 ? "" : "s"} sin guardar.
          </p>
        )}
        <button type="button" onClick={onCerrar} className="rounded-md border border-stone-300 px-4 py-2 text-sm text-stone-700 hover:bg-stone-100">
          {modificados.length ? "Cancelar" : "Cerrar"}
        </button>
        {puedeEditar && (
          <button
            type="button"
            onClick={guardar}
            disabled={guardando || modificados.length === 0 || invalido}
            className="rounded-md bg-stone-800 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700 disabled:opacity-50"
          >
            {guardando ? "Guardando…" : "Guardar mínimos"}
          </button>
        )}
      </div>
    </dialog>
  );
}
