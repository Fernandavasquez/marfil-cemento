"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { controlMensualApi, type ControlMensual } from "@/lib/api";
import {
  conceptosVisibles,
  exportarControlExcel,
  exportarControlPdf,
  nombreCorto,
  nombreMes,
} from "@/lib/control-mensual";
import { hoyLocal } from "@/lib/formato";
import { ExportarBoton } from "./exportar-boton";
import { useUsuario } from "./sesion";

/** Mes anterior o siguiente, AAAA-MM. */
function moverMes(mes: string, delta: number): string {
  const [a, m] = mes.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

const numero = (v: number, decimales: boolean) =>
  decimales
    ? v.toLocaleString("es-GT", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    : v.toLocaleString("es-GT");

/** Se arma solo en el navegador, con la sesión cargada: el mes inicial es el de hoy. */
export function ControlMensualPanel() {
  const usuario = useUsuario();
  if (!usuario) return <p className="text-sm text-stone-500">Cargando…</p>;
  return <Contenido />;
}

function Contenido() {
  const usuario = useUsuario();
  const esAdmin = usuario?.rol === "admin";
  const mesActual = hoyLocal().slice(0, 7);
  const [mes, setMes] = useState(mesActual);
  const [control, setControl] = useState<ControlMensual | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editando, setEditando] = useState(false);

  const recargar = useCallback(async () => {
    try {
      setControl(await controlMensualApi.ver(mes));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al cargar el control");
    }
  }, [mes]);

  useEffect(() => {
    let activo = true;
    controlMensualApi
      .ver(mes)
      .then((data) => {
        if (activo) {
          setControl(data);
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
  }, [mes]);

  const conceptos = control ? conceptosVisibles(control) : [];
  const productos =
    control?.categorias.reduce((n, c) => n + c.productos.length, 0) ?? 0;
  const boton =
    "rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-stone-700 hover:bg-stone-50 disabled:opacity-40";

  return (
    <div className="flex flex-col gap-6">
      {editando && control && (
        <RestanteInicialDialogo
          control={control}
          onCerrar={() => setEditando(false)}
          onGuardado={async () => {
            setEditando(false);
            await recargar();
          }}
        />
      )}

      <div className="flex flex-wrap items-end gap-3">
        <div className="flex items-end gap-1">
          <button
            type="button"
            onClick={() => setMes((m) => moverMes(m, -1))}
            className={boton}
            aria-label="Mes anterior"
          >
            ‹
          </button>
          <label className="flex flex-col gap-1 text-xs font-medium text-stone-600">
            Mes
            <input
              type="month"
              value={mes}
              max={mesActual}
              onChange={(e) => e.target.value && setMes(e.target.value)}
              className="rounded-md border border-stone-300 bg-white px-3 py-2 text-sm focus:border-stone-500 focus:outline-none"
            />
          </label>
          <button
            type="button"
            onClick={() => setMes((m) => moverMes(m, 1))}
            disabled={mes >= mesActual}
            className={boton}
            aria-label="Mes siguiente"
          >
            ›
          </button>
        </div>
        <h2 className="mr-auto text-lg font-semibold capitalize">
          {nombreMes(mes)}
        </h2>
        {esAdmin && control && (
          <button
            type="button"
            onClick={() => setEditando(true)}
            className={boton}
          >
            Restante inicial…
          </button>
        )}
        {control && (
          <ExportarBoton
            cantidad={productos}
            acciones={{
              excel: () => exportarControlExcel(control),
              pdf: () => exportarControlPdf(control),
            }}
          />
        )}
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </p>
      )}

      {cargando || !control ? (
        !error && <p className="text-sm text-stone-500">Cargando…</p>
      ) : productos === 0 ? (
        <p className="text-sm text-stone-500">
          No hay materia prima registrada.
        </p>
      ) : (
        <TablasControl control={control} />
      )}

      {control && productos > 0 && (
        <details className="rounded-lg border border-stone-200 bg-white p-4 text-sm text-stone-600">
          <summary className="cursor-pointer font-medium text-stone-800">
            ¿De dónde sale cada fila?
          </summary>
          <ul className="mt-3 flex flex-col gap-1">
            {conceptos.map((k) => (
              <li key={k.clave}>
                <span className="font-medium text-stone-800">
                  {k.titulo(control)}:
                </span>{" "}
                {k.ayuda}.
              </li>
            ))}
            <li className="mt-2">
              Para el inventario del primer mes, en Materia prima usa{" "}
              <span className="font-medium">Ajustar existencia</span> con fecha
              del día 1.
            </li>
          </ul>
        </details>
      )}
    </div>
  );
}

/** Un bloque por categoría, con los colores de la hoja de control. */
export function TablasControl({ control }: { control: ControlMensual }) {
  const conceptos = conceptosVisibles(control);
  return (
    <>
      {control.categorias.map((cat) => (
        <section
          key={cat.id ?? "sin"}
          className="overflow-x-auto rounded-xl border border-stone-300 bg-white shadow-sm"
        >
          <table className="w-full border-collapse text-sm tabular-nums">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 min-w-56 border-b border-r border-stone-300 bg-white" />
                <th
                  colSpan={cat.productos.length}
                  className="border-b border-stone-300 bg-[#A9D08E] px-3 py-1.5 text-center font-bold tracking-[0.3em] uppercase"
                >
                  {cat.nombre}
                </th>
              </tr>
              <tr>
                <th className="sticky left-0 z-10 border-b border-r border-stone-300 bg-white" />
                {cat.productos.map((p) => (
                  <th
                    key={p.id}
                    title={`${p.codigo} · ${p.nombre}`}
                    className="min-w-24 border-b border-r border-stone-300 bg-[#C6E0B4] px-2 py-1.5 text-center text-xs font-bold uppercase last:border-r-0"
                  >
                    {nombreCorto(p, cat.nombre)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {conceptos.map((k) => (
                <tr
                  key={k.clave}
                  style={{ backgroundColor: `#${k.fondo}` }}
                  className={k.fuerte ? "font-semibold" : ""}
                >
                  <th
                    scope="row"
                    title={k.ayuda}
                    style={{ backgroundColor: `#${k.fondo}` }}
                    className={`sticky left-0 z-10 cursor-help border-r border-b border-stone-300 px-3 py-1 text-left text-xs font-bold whitespace-nowrap uppercase ${k.clave === "restanteAnterior" ? "text-red-950" : ""}`}
                  >
                    {k.titulo(control)}
                  </th>
                  {cat.productos.map((p) => {
                    const v = p[k.clave];
                    const decimales =
                      k.clave === "facturado" || k.clave === "porSacar";
                    return (
                      <td
                        key={p.id}
                        className={`border-r border-b border-stone-300 px-2 py-1 text-right last:border-r-0 ${k.clave === "restanteAnterior" ? "text-red-950" : ""} ${v < 0 && k.clave !== "restanteAnterior" ? "text-red-700" : ""}`}
                      >
                        {numero(v, decimales)}
                        {k.clave === "restanteAnterior" && p.restanteFijado && (
                          <span
                            title="Restante inicial escrito por el administrador"
                            className="ml-1 text-[10px]"
                          >
                            ✎
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </>
  );
}

/**
 * El administrador escribe lo que su hoja traía como "Restante del mes anterior"
 * para el mes elegido. A partir de ahí el sistema lo arrastra solo.
 */
function RestanteInicialDialogo({
  control,
  onCerrar,
  onGuardado,
}: {
  control: ControlMensual;
  onCerrar: () => void;
  onGuardado: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [valores, setValores] = useState<Record<string, string>>({});
  const [originales, setOriginales] = useState<
    Record<string, { mes: string; cantidad: number }>
  >({});
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    let activo = true;
    controlMensualApi
      .pendientes()
      .then((lista) => {
        if (!activo) return;
        const porProducto = Object.fromEntries(
          lista.map((p) => [
            p.productoId,
            { mes: p.mes, cantidad: p.cantidad },
          ]),
        );
        setOriginales(porProducto);
        // Solo se precargan los que ya cuentan desde este mes; los demás se ven como referencia.
        setValores(
          Object.fromEntries(
            lista
              .filter((p) => p.mes === control.mes)
              .map((p) => [p.productoId, String(p.cantidad)]),
          ),
        );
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
  }, [control.mes]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cambios: { productoId: string; cantidad: number | null }[] = [];
    for (const cat of control.categorias) {
      for (const p of cat.productos) {
        const texto = (valores[p.id] ?? "").trim();
        const antes = originales[p.id];
        if (texto === "") {
          // Vacío quita el restante solo si era de este mes.
          if (antes?.mes === control.mes)
            cambios.push({ productoId: p.id, cantidad: null });
        } else if (
          !antes ||
          antes.mes !== control.mes ||
          antes.cantidad !== Number(texto)
        ) {
          cambios.push({ productoId: p.id, cantidad: Number(texto) });
        }
      }
    }
    if (cambios.length === 0) {
      onCerrar();
      return;
    }
    setGuardando(true);
    try {
      await controlMensualApi.guardarPendientes(control.mes, cambios);
      onGuardado();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al guardar");
      setGuardando(false);
    }
  }

  const input =
    "w-full rounded-md border border-stone-300 bg-white px-2 py-1.5 text-right text-sm tabular-nums focus:border-stone-500 focus:outline-none";

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onCerrar();
      }}
      aria-labelledby="restante-titulo"
      className="m-auto max-h-[90vh] w-[calc(100%-2rem)] max-w-3xl rounded-xl border border-stone-200 bg-white p-0 text-stone-900 shadow-xl backdrop:bg-stone-900/50"
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-4 p-6">
        <div>
          <h2 id="restante-titulo" className="text-lg font-semibold">
            Restante inicial de{" "}
            <span className="capitalize">{nombreMes(control.mes)}</span>
          </h2>
          <p className="text-sm text-stone-600">
            Escribe lo que tu hoja trae en{" "}
            <span className="font-medium">Restante del mes anterior</span> para
            este mes (puede ser negativo). Desde aquí el sistema lo arrastra
            solo a los meses siguientes. Deja vacío lo que no tenga restante.
          </p>
        </div>
        {cargando ? (
          <p className="text-sm text-stone-500">Cargando…</p>
        ) : (
          <div className="flex flex-col gap-4">
            {control.categorias.map((cat) => (
              <fieldset
                key={cat.id ?? "sin"}
                className="rounded-lg border border-stone-200 p-3"
              >
                <legend className="px-1 text-xs font-semibold tracking-wide text-stone-500 uppercase">
                  {cat.nombre}
                </legend>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                  {cat.productos.map((p) => {
                    const antes = originales[p.id];
                    return (
                      <label
                        key={p.id}
                        className="flex flex-col gap-1 text-xs font-medium text-stone-600"
                      >
                        <span title={p.nombre} className="truncate">
                          {nombreCorto(p, cat.nombre)}
                        </span>
                        <input
                          type="number"
                          step="1"
                          inputMode="numeric"
                          value={valores[p.id] ?? ""}
                          onChange={(e) =>
                            setValores((v) => ({
                              ...v,
                              [p.id]: e.target.value,
                            }))
                          }
                          placeholder="0"
                          className={input}
                        />
                        {antes && antes.mes !== control.mes && (
                          <span className="font-normal text-stone-400">
                            Ya tiene {antes.cantidad.toLocaleString("es-GT")}{" "}
                            desde {nombreMes(antes.mes)}
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            ))}
          </div>
        )}
        {error && (
          <p
            role="alert"
            className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
          >
            {error}
          </p>
        )}
        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={onCerrar}
            className="rounded-md border border-stone-300 px-4 py-2 text-sm text-stone-700 hover:bg-stone-100"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={guardando || cargando}
            className="rounded-md bg-stone-800 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700 disabled:opacity-50"
          >
            {guardando ? "Guardando…" : "Guardar"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
