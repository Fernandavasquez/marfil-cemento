"use client";

import { useEffect, useMemo, useState } from "react";
import { bitacoraApi, usuariosApi, type RegistroBitacora, type Usuario } from "@/lib/api";
import type { Reporte } from "@/lib/exportar";
import { formatoDia, formatoFecha, hoyLocal } from "@/lib/formato";
import { ExportarBoton } from "./exportar-boton";
import { useUsuario } from "./sesion";

const MODULOS = [
  "Pedidos",
  "Salidas de bodega",
  "Facturas a clientes",
  "Cobros",
  "Inventario",
  "Materia prima",
  "Control mensual",
  "Cierre de mes",
  "Clientes",
  "Bancos",
  "Categorías",
  "Usuarios",
  "Mi cuenta",
];

/** Color según lo que se hizo: anular y borrar en rojo, crear en verde. */
function tono(accion: string) {
  if (/^(Anuló|Eliminó|Quitó|Reabrió)/.test(accion)) return "bg-red-100 text-red-800";
  if (/^(Registró|Creó|Agregó|Liberó|Cerró)/.test(accion)) return "bg-green-100 text-green-800";
  return "bg-stone-100 text-stone-700";
}

const haceUnaSemana = () => {
  const d = new Date(`${hoyLocal()}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 7);
  return d.toISOString().slice(0, 10);
};

export function BitacoraPanel() {
  const usuario = useUsuario();
  if (!usuario) return <p className="text-sm text-stone-500">Cargando…</p>;
  if (usuario.rol !== "admin") return <p className="text-sm text-stone-600">Solo el administrador puede ver la bitácora.</p>;
  return <Contenido />;
}

function Contenido() {
  const [desde, setDesde] = useState(haceUnaSemana);
  const [hasta, setHasta] = useState(hoyLocal);
  const [usuarioId, setUsuarioId] = useState("");
  const [modulo, setModulo] = useState("");
  const [buscar, setBuscar] = useState("");
  const [buscarAplicado, setBuscarAplicado] = useState("");
  const [registros, setRegistros] = useState<RegistroBitacora[] | null>(null);
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [error, setError] = useState<string | null>(null);

  // Espera a que se deje de escribir para buscar.
  useEffect(() => {
    const t = setTimeout(() => setBuscarAplicado(buscar.trim()), 400);
    return () => clearTimeout(t);
  }, [buscar]);

  useEffect(() => {
    let activo = true;
    bitacoraApi
      .listar({ desde, hasta, usuarioId: usuarioId || undefined, modulo: modulo || undefined, buscar: buscarAplicado || undefined })
      .then((r) => {
        if (!activo) return;
        setRegistros(r);
        setError(null);
      })
      .catch((e) => activo && setError(e instanceof Error ? e.message : "No se pudo leer la bitácora"));
    return () => {
      activo = false;
    };
  }, [desde, hasta, usuarioId, modulo, buscarAplicado]);

  useEffect(() => {
    usuariosApi.listar().then(setUsuarios).catch(() => setUsuarios([]));
  }, []);

  // Agrupa por día para leerla más fácil.
  const porDia = useMemo(() => {
    const grupos: { dia: string; filas: RegistroBitacora[] }[] = [];
    for (const r of registros ?? []) {
      const dia = new Date(r.fecha).toLocaleDateString("en-CA", { timeZone: "America/Guatemala" });
      const ultimo = grupos.at(-1);
      if (ultimo?.dia === dia) ultimo.filas.push(r);
      else grupos.push({ dia, filas: [r] });
    }
    return grupos;
  }, [registros]);

  const input = "rounded-md border border-stone-300 bg-white px-3 py-2 text-sm focus:border-stone-500 focus:outline-none";
  const etiqueta = "flex flex-col gap-1 text-xs font-medium text-stone-600";

  const reporte = (): Reporte<RegistroBitacora> => ({
    titulo: "Bitácora de cambios",
    archivo: `bitacora-${desde}-${hasta}`,
    filtros: [
      `Del ${formatoDia(desde)} al ${formatoDia(hasta)}`,
      usuarioId ? `Usuario: ${usuarios.find((u) => u.id === usuarioId)?.nombre ?? ""}` : "",
      modulo ? `Módulo: ${modulo}` : "",
      buscarAplicado ? `Búsqueda: "${buscarAplicado}"` : "",
    ].filter(Boolean),
    excel: {
      filas: registros ?? [],
      columnas: [
        { titulo: "Fecha y hora", valor: (r) => formatoFecha(r.fecha), ancho: 18 },
        { titulo: "Usuario", valor: (r) => r.usuarioNombre, ancho: 20 },
        { titulo: "Rol", valor: (r) => r.rol, ancho: 11 },
        { titulo: "Módulo", valor: (r) => r.modulo, ancho: 18 },
        { titulo: "Acción", valor: (r) => r.accion, ancho: 26 },
        { titulo: "Documento", valor: (r) => r.referencia, ancho: 40 },
        { titulo: "Detalle", valor: (r) => r.detalle, ancho: 40 },
      ],
    },
  });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
        <label className={etiqueta}>
          Desde
          <input type="date" value={desde} max={hasta} onChange={(e) => e.target.value && setDesde(e.target.value)} className={input} />
        </label>
        <label className={etiqueta}>
          Hasta
          <input type="date" value={hasta} min={desde} max={hoyLocal()} onChange={(e) => e.target.value && setHasta(e.target.value)} className={input} />
        </label>
        <label className={etiqueta}>
          Usuario
          <select value={usuarioId} onChange={(e) => setUsuarioId(e.target.value)} className={input}>
            <option value="">Todos</option>
            {usuarios.map((u) => (
              <option key={u.id} value={u.id}>
                {u.nombre}
              </option>
            ))}
          </select>
        </label>
        <label className={etiqueta}>
          Módulo
          <select value={modulo} onChange={(e) => setModulo(e.target.value)} className={input}>
            <option value="">Todos</option>
            {MODULOS.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
        <label className={`${etiqueta} min-w-56 flex-1`}>
          Buscar
          <input type="search" value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="N.º de factura, pedido, cliente, motivo…" className={input} />
        </label>
        <ExportarBoton cantidad={registros?.length ?? 0} reporte={reporte} />
      </div>

      {error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}
      {registros && registros.length >= 1000 && (
        <p className="text-xs text-amber-800">Se muestran los 1,000 cambios más recientes: acorta las fechas para ver los anteriores.</p>
      )}

      <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="border-b border-stone-200 bg-stone-50 text-left text-stone-600">
            <tr>
              <th className="px-4 py-3">Hora</th>
              <th className="px-4 py-3">Usuario</th>
              <th className="px-4 py-3">Acción</th>
              <th className="px-4 py-3">Documento y detalle</th>
            </tr>
          </thead>
          <tbody>
            {!registros ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-stone-500">Cargando…</td>
              </tr>
            ) : registros.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-stone-500">No hay cambios con estos filtros.</td>
              </tr>
            ) : (
              porDia.map((g) => [
                <tr key={g.dia} className="bg-stone-100/70">
                  <td colSpan={4} className="px-4 py-1.5 text-xs font-semibold tracking-wide text-stone-600 uppercase">
                    {formatoDia(g.dia)} · {g.filas.length} cambio{g.filas.length === 1 ? "" : "s"}
                  </td>
                </tr>,
                ...g.filas.map((r) => (
                  <tr key={r.id} className="border-b border-stone-100 align-top">
                    <td className="px-4 py-2.5 whitespace-nowrap tabular-nums text-stone-600">
                      {new Date(r.fecha).toLocaleTimeString("es-GT", { hour: "2-digit", minute: "2-digit", timeZone: "America/Guatemala" })}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="font-medium">{r.usuarioNombre}</div>
                      <div className="text-xs text-stone-500">{r.rol}</div>
                    </td>
                    <td className="px-4 py-2.5">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${tono(r.accion)}`}>{r.accion}</span>
                      <div className="mt-0.5 text-xs text-stone-500">{r.modulo}</div>
                    </td>
                    <td className="px-4 py-2.5">
                      <div>{r.referencia || <span className="text-stone-400">—</span>}</div>
                      {r.detalle && <div className="text-xs text-stone-500">{r.detalle}</div>}
                    </td>
                  </tr>
                )),
              ])
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
