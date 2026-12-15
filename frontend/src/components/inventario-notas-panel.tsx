"use client";

import { useEffect, useState } from "react";
import {
  FORMAS_PAGO,
  notasEntradaApi,
  textoFormaPago,
  type FiltroNotas,
  type FormaPago,
  type NotaEntrada,
} from "@/lib/api";
import { formatoQuetzales } from "@/lib/formato";
import { ExportarBoton } from "./exportar-boton";
import { NotasListaCompacta } from "./notas-lista-compacta";
import { reporteNotas } from "@/lib/reportes";

type Todos = "todos";
/** Pendiente → Liberado (por facturar) → Facturado. */
type Etapa = "pendiente" | "por_facturar" | "facturado";

const ESTADOS: { valor: Etapa | Todos; texto: string }[] = [
  { valor: "todos", texto: "Todos los estados" },
  { valor: "pendiente", texto: "Pendientes" },
  { valor: "por_facturar", texto: "Liberados por facturar" },
  { valor: "facturado", texto: "Facturados" },
];

const FILTRO_ETAPA: Record<Etapa | Todos, FiltroNotas> = {
  todos: {},
  pendiente: { estado: "pendiente" },
  por_facturar: { estado: "liberado", facturado: "no" },
  facturado: { facturado: "si" },
};

export function InventarioNotasPanel() {
  const [notas, setNotas] = useState<NotaEntrada[]>([]);
  const [estado, setEstado] = useState<Etapa | Todos>("todos");
  const [formaPago, setFormaPago] = useState<FormaPago | Todos>("todos");
  const [busqueda, setBusqueda] = useState("");
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Busca mientras se escribe, esperando 300 ms entre teclas.
  useEffect(() => {
    const filtro: FiltroNotas = {
      ...FILTRO_ETAPA[estado],
      formaPago: formaPago === "todos" ? undefined : formaPago,
      numeroPedido: busqueda.trim() || undefined,
    };
    let activo = true;
    const espera = setTimeout(() => {
      notasEntradaApi
        .listar(filtro)
        .then((data) => {
          if (activo) {
            setNotas(data);
            setError(null);
          }
        })
        .catch((e: Error) => {
          if (activo) setError(e.message);
        })
        .finally(() => {
          if (activo) setCargando(false);
        });
    }, 300);
    return () => {
      activo = false;
      clearTimeout(espera);
    };
  }, [estado, formaPago, busqueda]);

  const pendientes = notas.filter((n) => n.estado === "pendiente");
  const facturados = notas.filter((n) => n.facturadoEn).length;
  const porFacturar = notas.length - pendientes.length - facturados;
  const total = notas.reduce((suma, n) => suma + n.total, 0);
  const totalPendiente = pendientes.reduce((suma, n) => suma + n.total, 0);
  const sacos = notas.reduce((suma, n) => suma + n.lineas.reduce((s, l) => s + l.cantidad, 0), 0);

  const input =
    "rounded-md border border-stone-300 bg-white px-3 py-2 text-sm focus:border-stone-500 focus:outline-none";

  const tarjeta = (titulo: string, valor: string, detalle?: string) => (
    <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
      <div className="text-xs font-medium uppercase tracking-wide text-stone-500">{titulo}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums text-stone-900">{valor}</div>
      {detalle && <div className="mt-0.5 text-xs text-stone-500">{detalle}</div>}
    </div>
  );

  return (
    <div className="flex flex-col gap-6">
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tarjeta("Pedidos", notas.length.toLocaleString("es-GT"), `${pendientes.length} pendientes · ${porFacturar} por facturar · ${facturados} facturados`)}
        {tarjeta("Cantidad", sacos.toLocaleString("es-GT"), "unidades en los pedidos")}
        {tarjeta("Monto total", formatoQuetzales(total))}
        {tarjeta("Pendiente de recoger", formatoQuetzales(totalPendiente))}
      </section>

      <section className="flex flex-wrap items-end gap-3 rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
        <label className="flex flex-col gap-1 text-xs font-medium text-stone-600">
          Número de pedido
          <input
            type="search"
            inputMode="numeric"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Ej. 0112697063"
            className={`${input} w-56 font-mono`}
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-stone-600">
          Estado
          <select value={estado} onChange={(e) => setEstado(e.target.value as Etapa | Todos)} className={input}>
            {ESTADOS.map((f) => (
              <option key={f.valor} value={f.valor}>
                {f.texto}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-stone-600">
          Forma de pago
          <select value={formaPago} onChange={(e) => setFormaPago(e.target.value as FormaPago | Todos)} className={input}>
            <option value="todos">Todas</option>
            {FORMAS_PAGO.map((f) => (
              <option key={f.valor} value={f.valor}>
                {f.texto}
              </option>
            ))}
          </select>
        </label>
        <div className="ml-auto">
          <ExportarBoton
            cantidad={notas.length}
            reporte={() =>
              reporteNotas(notas, "Inventario de notas de entrada", "inventario-notas", [
                ...(estado !== "todos" ? [`Estado: ${ESTADOS.find((e) => e.valor === estado)?.texto}`] : []),
                ...(formaPago !== "todos" ? [`Forma de pago: ${textoFormaPago(formaPago)}`] : []),
                ...(busqueda.trim() ? [`Pedido: ${busqueda.trim()}`] : []),
              ])
            }
          />
        </div>
      </section>

      {error && (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
      )}

      <NotasListaCompacta notas={notas} cargando={cargando} vacio="No hay pedidos con estos filtros." />
    </div>
  );
}
