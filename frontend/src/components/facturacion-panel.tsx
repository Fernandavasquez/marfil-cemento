"use client";

import { useCallback, useEffect, useState } from "react";
import { FORMAS_PAGO, notasEntradaApi, textoFormaPago, type FormaPago, type NotaEntrada } from "@/lib/api";
import { reporteNotas } from "@/lib/reportes";
import { formatoQuetzales } from "@/lib/formato";
import { useConfirmar } from "./confirmar-dialogo";
import { FacturarDialogo } from "./facturar-dialogo";
import { ExportarBoton } from "./exportar-boton";
import { NotasListaCompacta } from "./notas-lista-compacta";
import { useUsuario } from "./sesion";

type Vista = "no" | "si";

/** Suma en centavos para no acumular errores de coma flotante. */
const sumar = (montos: number[]) => montos.reduce((c, m) => c + Math.round(m * 100), 0) / 100;

const VISTAS: { valor: Vista; texto: string }[] = [
  { valor: "no", texto: "Por facturar" },
  { valor: "si", texto: "Facturados" },
];

export function FacturacionPanel() {
  const usuario = useUsuario();
  const puedeFacturar = usuario?.rol === "admin" || usuario?.rol === "secretaria";
  const puedeDeshacer = usuario?.rol === "admin";
  const [confirmar, dialogo] = useConfirmar();

  const [notas, setNotas] = useState<NotaEntrada[]>([]);
  const [vista, setVista] = useState<Vista>("no");
  const [formaPago, setFormaPago] = useState<FormaPago | "todos">("todos");
  const [busqueda, setBusqueda] = useState("");
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exito, setExito] = useState<string | null>(null);
  const [facturando, setFacturando] = useState<NotaEntrada | null>(null);
  const [procesando, setProcesando] = useState<string | null>(null);
  // Resumen de ambos grupos (sin la búsqueda por número): cuántos y cuánto suman.
  const [resumen, setResumen] = useState<Record<Vista, { n: number; total: number }> | null>(null);
  const [version, setVersion] = useState(0);

  // Solo pedidos liberados: los pendientes todavía no se recogen.
  const filtro = useCallback(
    () => ({
      estado: "liberado" as const,
      facturado: vista,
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

  useEffect(() => {
    let activo = true;
    notasEntradaApi
      .listar({ estado: "liberado", formaPago: formaPago === "todos" ? undefined : formaPago })
      .then((data) => {
        if (!activo) return;
        const grupo = (lista: NotaEntrada[]) => ({ n: lista.length, total: sumar(lista.map((n) => n.total)) });
        setResumen({ no: grupo(data.filter((n) => !n.facturadoEn)), si: grupo(data.filter((n) => n.facturadoEn)) });
      })
      .catch(() => undefined);
    return () => {
      activo = false;
    };
  }, [formaPago, version]);

  async function recargar() {
    setNotas(await notasEntradaApi.listar(filtro()));
    setVersion((v) => v + 1);
  }

  async function facturado(nota: NotaEntrada) {
    setFacturando(null);
    setError(null);
    setExito(`Pedido ${nota.numeroPedido} facturado con la factura ${nota.facturaNumero}.`);
    await recargar();
  }

  async function deshacer(nota: NotaEntrada) {
    const ok = await confirmar({
      titulo: `Quitar la factura del pedido ${nota.numeroPedido}`,
      mensaje: (
        <>
          Se borrarán los datos de la factura <strong className="font-mono">{nota.facturaNumero}</strong> y el pedido
          volverá a <strong>Por facturar</strong>.
        </>
      ),
      confirmar: "Quitar factura",
      peligro: true,
    });
    if (!ok) return;
    setProcesando(nota.id);
    try {
      await notasEntradaApi.deshacerFactura(nota.id);
      setError(null);
      setExito(`Se quitó la factura del pedido ${nota.numeroPedido}.`);
      await recargar();
    } catch (e) {
      setExito(null);
      setError(e instanceof Error ? e.message : "Error al quitar la factura");
    } finally {
      setProcesando(null);
    }
  }

  const total = sumar(notas.map((n) => n.total));
  const input =
    "rounded-md border border-stone-300 bg-white px-3 py-2 text-sm focus:border-stone-500 focus:outline-none";

  const acciones =
    vista === "no"
      ? puedeFacturar
        ? (n: NotaEntrada) => (
            <button
              onClick={() => setFacturando(n)}
              className="rounded-md bg-stone-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-stone-700"
            >
              Facturar
            </button>
          )
        : undefined
      : puedeDeshacer
        ? (n: NotaEntrada) => (
            <button
              onClick={() => deshacer(n)}
              disabled={procesando === n.id}
              className="text-xs text-red-600 hover:underline disabled:opacity-50"
            >
              Quitar factura
            </button>
          )
        : undefined;

  return (
    <div className="flex flex-col gap-6">
      {dialogo}
      {facturando && (
        <FacturarDialogo nota={facturando} onCerrar={() => setFacturando(null)} onGuardado={facturado} />
      )}

      {resumen && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {([
            { vista: "no", titulo: "Por facturar", color: "border-amber-300 bg-amber-50 text-amber-900" },
            { vista: "si", titulo: "Ya facturados", color: "border-green-300 bg-green-50 text-green-900" },
          ] as const).map((t) => (
            <button
              key={t.vista}
              type="button"
              onClick={() => setVista(t.vista)}
              aria-pressed={vista === t.vista}
              className={`rounded-xl border p-4 text-left shadow-sm transition ${t.color} ${vista === t.vista ? "ring-2 ring-stone-800" : "hover:shadow"}`}
            >
              <div className="text-xs font-semibold tracking-wide uppercase">{t.titulo}</div>
              <div className="mt-1 text-2xl font-semibold tabular-nums">{formatoQuetzales(resumen[t.vista].total)}</div>
              <div className="text-sm">
                {resumen[t.vista].n} pedido{resumen[t.vista].n === 1 ? "" : "s"}
              </div>
            </button>
          ))}
          <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
            <div className="text-xs font-semibold tracking-wide text-stone-500 uppercase">Total liberado</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums">{formatoQuetzales(sumar([resumen.no.total, resumen.si.total]))}</div>
            <div className="text-sm text-stone-600">
              {resumen.no.n + resumen.si.n} pedidos{formaPago !== "todos" ? ` · ${textoFormaPago(formaPago)}` : ""}
            </div>
          </div>
        </div>
      )}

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
            {vista === "no" && " por facturar"}
          </p>
          <div className="ml-auto">
            <ExportarBoton
              cantidad={notas.length}
              reporte={() =>
                reporteNotas(notas, vista === "no" ? "Pedidos por facturar" : "Pedidos facturados", vista === "no" ? "por-facturar" : "facturados", [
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
            ? `No hay pedidos ${vista === "no" ? "por facturar" : "facturados"} con el número ${busqueda}.`
            : vista === "no"
              ? "No hay pedidos liberados pendientes de facturar."
              : "Aún no hay pedidos facturados."
        }
        acciones={acciones}
      />
    </div>
  );
}
