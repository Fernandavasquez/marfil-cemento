"use client";

import { useCallback, useEffect, useState } from "react";
import {
  FORMAS_PAGO,
  notasEntradaApi,
  textoFormaPago,
  type EstadoNotaEntrada,
  type FormaPago,
  type NotaEntrada,
} from "@/lib/api";
import { formatoQuetzales } from "@/lib/formato";
import { useConfirmar } from "./confirmar-dialogo";
import { ExportarBoton } from "./exportar-boton";
import { NotasListaCompacta } from "./notas-lista-compacta";
import { reporteNotas } from "@/lib/reportes";

const VISTAS: { valor: EstadoNotaEntrada; texto: string }[] = [
  { valor: "pendiente", texto: "Pendientes" },
  { valor: "liberado", texto: "Liberados" },
];

export function LiberarPedidosPanel() {
  const [confirmar, dialogo] = useConfirmar();
  const [notas, setNotas] = useState<NotaEntrada[]>([]);
  const [vista, setVista] = useState<EstadoNotaEntrada>("pendiente");
  const [formaPago, setFormaPago] = useState<FormaPago | "todos">("todos");
  const [busqueda, setBusqueda] = useState("");
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exito, setExito] = useState<string | null>(null);
  const [procesando, setProcesando] = useState<string | null>(null);

  const filtro = useCallback(
    () => ({
      estado: vista,
      formaPago: formaPago === "todos" ? undefined : formaPago,
      numeroPedido: busqueda.trim() || undefined,
    }),
    [vista, formaPago, busqueda],
  );

  // Busca mientras se escribe, esperando 300 ms entre teclas.
  useEffect(() => {
    let activo = true;
    const espera = setTimeout(() => {
      notasEntradaApi
        .listar(filtro())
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
  }, [filtro]);

  async function recargar() {
    setNotas(await notasEntradaApi.listar(filtro()));
  }

  async function liberar(nota: NotaEntrada) {
    const ok = await confirmar({
      titulo: `Liberar el pedido ${nota.numeroPedido}`,
      mensaje: (
        <>
          <p>Confirma que el piloto ya recogió en {nota.lugarEntrega}:</p>
          <ul className="my-2 list-disc pl-5">
            {nota.lineas.map((l) => (
              <li key={l.id}>
                <strong>{l.cantidad.toLocaleString("es-GT")}</strong> {l.producto.nombre}
              </li>
            ))}
          </ul>
          <p>
            El pedido pasará a <strong>Liberados</strong> y esta materia prima se sumará a la existencia. No se puede deshacer.
          </p>
        </>
      ),
      confirmar: "Liberar pedido",
    });
    if (!ok) return;
    setProcesando(nota.id);
    try {
      await notasEntradaApi.liberar(nota.id);
      setError(null);
      setExito(`Pedido ${nota.numeroPedido} liberado.`);
      await recargar();
    } catch (e) {
      setExito(null);
      setError(e instanceof Error ? e.message : "Error al liberar");
    } finally {
      setProcesando(null);
    }
  }

  async function eliminar(nota: NotaEntrada) {
    const ok = await confirmar({
      titulo: `Eliminar el pedido ${nota.numeroPedido}`,
      mensaje: "La nota de entrada se borrará para siempre y no se puede deshacer.",
      confirmar: "Eliminar",
      peligro: true,
      escribir: nota.numeroPedido,
    });
    if (!ok) return;
    setProcesando(nota.id);
    try {
      await notasEntradaApi.eliminar(nota.id);
      setError(null);
      setExito(`Pedido ${nota.numeroPedido} eliminado.`);
      await recargar();
    } catch (e) {
      setExito(null);
      setError(e instanceof Error ? e.message : "Error al eliminar");
    } finally {
      setProcesando(null);
    }
  }

  const total = notas.reduce((suma, n) => suma + n.total, 0);
  const input =
    "rounded-md border border-stone-300 bg-white px-3 py-2 text-sm focus:border-stone-500 focus:outline-none";

  return (
    <div className="flex flex-col gap-6">
      {dialogo}
      <section className="flex flex-col gap-4 rounded-xl border border-stone-200 bg-white p-6 shadow-sm">
        <label className="flex flex-col gap-1 text-sm font-medium text-stone-700">
          Buscar por número de pedido
          <input
            type="search"
            inputMode="numeric"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Ej. 0112697063"
            autoFocus
            className={`${input} max-w-md font-mono text-base`}
          />
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex gap-1 rounded-lg bg-stone-200 p-1">
            {VISTAS.map((v) => (
              <button
                key={v.valor}
                onClick={() => setVista(v.valor)}
                className={`rounded-md px-3 py-1.5 text-sm ${
                  vista === v.valor ? "bg-white font-medium shadow-sm" : "text-stone-600 hover:text-stone-900"
                }`}
              >
                {v.texto}
              </button>
            ))}
          </div>
          <select value={formaPago} onChange={(e) => setFormaPago(e.target.value as FormaPago | "todos")} className={input} aria-label="Filtrar por forma de pago">
            <option value="todos">Todas las formas de pago</option>
            {FORMAS_PAGO.map((f) => (
              <option key={f.valor} value={f.valor}>
                {f.texto}
              </option>
            ))}
          </select>
          <p className="text-sm text-stone-600">
            {notas.length} pedido{notas.length === 1 ? "" : "s"} ·{" "}
            <span className="font-semibold text-stone-900">{formatoQuetzales(total)}</span>
          </p>
          <div className="ml-auto">
            <ExportarBoton
              cantidad={notas.length}
              reporte={() =>
                reporteNotas(notas, vista === "pendiente" ? "Pedidos pendientes de liberar" : "Pedidos liberados", vista === "pendiente" ? "pedidos-pendientes" : "pedidos-liberados", [
                  ...(formaPago !== "todos" ? [`Forma de pago: ${textoFormaPago(formaPago)}`] : []),
                  ...(busqueda.trim() ? [`Pedido: ${busqueda.trim()}`] : []),
                ])
              }
            />
          </div>
        </div>
      </section>

      {exito && (
        <p role="status" className="rounded-md border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">{exito}</p>
      )}
      {error && (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
      )}

      <NotasListaCompacta
        notas={notas}
        cargando={cargando}
        vacio={
          busqueda
            ? `No hay pedidos ${vista === "pendiente" ? "pendientes" : "liberados"} con el número ${busqueda}.`
            : vista === "pendiente"
              ? "No hay pedidos pendientes de liberar."
              : "Aún no hay pedidos liberados."
        }
        acciones={
          vista === "pendiente"
            ? (n) => (
                <div className="flex justify-end gap-3">
                  <button
                    onClick={() => liberar(n)}
                    disabled={procesando === n.id}
                    className="rounded-md bg-green-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-green-600 disabled:opacity-50"
                  >
                    Liberar
                  </button>
                  <button
                    onClick={() => eliminar(n)}
                    disabled={procesando === n.id}
                    className="text-xs text-red-600 hover:underline disabled:opacity-50"
                  >
                    Eliminar
                  </button>
                </div>
              )
            : undefined
        }
      />
    </div>
  );
}
