"use client";

import { useEffect, useState } from "react";
import { facturasApi, type Estadisticas, type TopVenta, type VentaMes } from "@/lib/api";
import { formatoCantidad, formatoDia, formatoQuetzales } from "@/lib/formato";

/** Una sola serie: un solo color de datos (validado contra fondo blanco). Los textos van en tinta, no en este color. */
const COLOR = "#257de0";

const nombreMesCorto = (mes: string) =>
  new Intl.DateTimeFormat("es-GT", { month: "short", timeZone: "UTC" }).format(new Date(`${mes}-01T00:00:00Z`)).replace(".", "");
/** "Noviembre 2026" */
const nombreMesLargo = (mes: string) => {
  const t = new Intl.DateTimeFormat("es-GT", { month: "long", timeZone: "UTC" }).format(new Date(`${mes}-01T00:00:00Z`));
  return `${t.charAt(0).toUpperCase()}${t.slice(1)} ${mes.slice(0, 4)}`;
};

/** Q 1.2 M, Q 350 mil: para ejes y etiquetas cortas. */
function quetzalesCorto(v: number) {
  if (v >= 1_000_000) return `Q ${(v / 1_000_000).toLocaleString("es-GT", { maximumFractionDigits: 1 })} M`;
  if (v >= 1_000) return `Q ${Math.round(v / 1_000).toLocaleString("es-GT")} mil`;
  return `Q ${Math.round(v).toLocaleString("es-GT")}`;
}

/** Tope "redondo" del eje y sus 4 divisiones. */
function escala(max: number): number[] {
  if (max <= 0) return [0];
  const paso0 = max / 4;
  const potencia = 10 ** Math.floor(Math.log10(paso0));
  const paso = ([1, 2, 2.5, 5, 10].find((m) => m * potencia >= paso0) ?? 10) * potencia;
  return [0, 1, 2, 3, 4].map((i) => i * paso);
}

/** Gráficas de ventas para quienes ven facturas. Carga sus propios datos. */
export function GraficasVentas() {
  const [datos, setDatos] = useState<Estadisticas | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let activo = true;
    facturasApi
      .estadisticas()
      .then((d) => activo && setDatos(d))
      .catch((e) => activo && setError(e instanceof Error ? e.message : "No se pudieron cargar las ventas"));
    return () => {
      activo = false;
    };
  }, []);

  if (error) return <p className="text-sm text-red-700">{error}</p>;
  if (!datos) return <div className="h-64 animate-pulse rounded-xl bg-stone-200/60" aria-label="Cargando ventas" />;

  const total = datos.meses.reduce((s, m) => s + Math.round(m.facturado * 100), 0) / 100;
  const periodo = `del ${formatoDia(datos.desde)} al ${formatoDia(datos.hasta)}`;

  return (
    <section className="flex flex-col gap-4" aria-labelledby="titulo-ventas">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="titulo-ventas" className="text-lg font-semibold">Ventas</h2>
        <p className="text-sm text-stone-600">
          {formatoQuetzales(total)} facturado en los últimos 12 meses
        </p>
      </div>
      <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5">
        <h3 className="text-sm font-semibold">Facturado por mes</h3>
        <p className="mb-3 text-xs text-stone-500">Facturas vigentes a clientes; toca o pasa el cursor por un mes para ver lo cobrado.</p>
        <ColumnasMes meses={datos.meses} />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <BarrasTop
          titulo="Materia prima más vendida"
          detalle={`Por monto facturado, ${periodo}`}
          filas={datos.materiaPrima}
          unidad={(f) => `${formatoCantidad(f.cantidad)} unidades`}
        />
        <BarrasTop
          titulo="Mejores clientes"
          detalle={`Por monto facturado, ${periodo}`}
          filas={datos.clientes}
          unidad={(f) => `${f.cantidad} factura${f.cantidad === 1 ? "" : "s"}`}
        />
      </div>
    </section>
  );
}

function ColumnasMes({ meses }: { meses: VentaMes[] }) {
  const [activo, setActivo] = useState<number | null>(null);
  const marcas = escala(Math.max(...meses.map((m) => m.facturado)));
  const tope = marcas.at(-1) || 1;
  const ultimo = meses.length - 1;
  const conVentas = meses.some((m) => m.facturado > 0);

  return (
    <div>
      <div className="relative flex h-56 pl-16" onMouseLeave={() => setActivo(null)}>
        {/* Eje y y líneas guía, discretas */}
        {marcas.map((v) => (
          <div key={v} className="pointer-events-none absolute right-0 left-16 border-t border-stone-100" style={{ bottom: `${(v / tope) * 100}%` }}>
            <span className="absolute -top-2 -left-16 w-14 text-right text-[11px] text-stone-500 tabular-nums">{quetzalesCorto(v)}</span>
          </div>
        ))}
        <div className="absolute right-0 bottom-0 left-16 border-t border-stone-300" />
        <ul className="relative flex h-full flex-1 items-end gap-0.5" role="list" aria-label="Facturado por mes">
          {meses.map((m, i) => {
            const alto = (m.facturado / tope) * 100;
            const etiqueta = `${nombreMesLargo(m.mes)}: ${formatoQuetzales(m.facturado)} facturado en ${m.facturas} factura${m.facturas === 1 ? "" : "s"}, ${formatoQuetzales(m.cobrado)} cobrado`;
            return (
              <li
                key={m.mes}
                tabIndex={0}
                aria-label={etiqueta}
                onMouseEnter={() => setActivo(i)}
                onFocus={() => setActivo(i)}
                onBlur={() => setActivo(null)}
                className="group relative flex h-full flex-1 cursor-default items-end justify-center outline-none"
              >
                {/* Zona de toque más grande que la barra */}
                <div
                  className={`w-full max-w-6 rounded-t-[4px] transition-opacity ${activo !== null && activo !== i ? "opacity-40" : ""}`}
                  style={{ height: `${alto}%`, minHeight: m.facturado > 0 ? 2 : 0, backgroundColor: COLOR }}
                />
                {i === ultimo && m.facturado > 0 && activo === null && (
                  <span className="absolute right-0 text-[11px] font-medium whitespace-nowrap text-stone-800 tabular-nums max-sm:hidden" style={{ bottom: `calc(${alto}% + 4px)` }}>
                    {quetzalesCorto(m.facturado)}
                  </span>
                )}
                {activo === i && (
                  <div
                    role="tooltip"
                    className={`absolute z-10 w-48 rounded-lg border border-stone-200 bg-white p-3 text-xs shadow-lg ${i > meses.length / 2 ? "right-0" : "left-0"}`}
                    style={{ bottom: `calc(${Math.min(alto, 70)}% + 8px)` }}
                  >
                    <div className="mb-1 font-semibold">{nombreMesLargo(m.mes)}</div>
                    <div className="flex justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-stone-600">
                        <span className="inline-block size-2 rounded-sm" style={{ backgroundColor: COLOR }} /> Facturado
                      </span>
                      <span className="font-medium tabular-nums">{formatoQuetzales(m.facturado)}</span>
                    </div>
                    <div className="flex justify-between gap-2 text-stone-600">
                      <span>Cobrado</span>
                      <span className="tabular-nums">{formatoQuetzales(m.cobrado)}</span>
                    </div>
                    <div className="flex justify-between gap-2 text-stone-600">
                      <span>Facturas</span>
                      <span className="tabular-nums">{m.facturas}</span>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        {!conVentas && <p className="absolute inset-0 flex items-center justify-center pl-16 text-sm text-stone-500">Sin facturas en estos 12 meses.</p>}
      </div>
      <div className="flex gap-0.5 pt-1 pl-16" aria-hidden>
        {meses.map((m, i) => (
          <span key={m.mes} className={`min-w-0 flex-1 text-center text-[11px] capitalize ${i === ultimo ? "font-semibold text-stone-800" : "text-stone-500"}`}>
            {/* En celular solo cada tercer mes, para que no se encimen */}
            <span className={i % 3 === ultimo % 3 ? "" : "max-sm:invisible"}>{nombreMesCorto(m.mes)}</span>
          </span>
        ))}
      </div>
      <details className="mt-3 text-xs">
        <summary className="cursor-pointer text-stone-500 hover:text-stone-800">Ver como tabla</summary>
        <table className="mt-2 w-full tabular-nums">
          <thead className="text-left text-stone-500">
            <tr>
              <th className="py-1 font-medium">Mes</th>
              <th className="py-1 text-right font-medium">Facturas</th>
              <th className="py-1 text-right font-medium">Facturado</th>
              <th className="py-1 text-right font-medium">Cobrado</th>
            </tr>
          </thead>
          <tbody>
            {meses.map((m) => (
              <tr key={m.mes} className="border-t border-stone-100">
                <td className="py-1">{nombreMesLargo(m.mes)}</td>
                <td className="py-1 text-right">{m.facturas}</td>
                <td className="py-1 text-right">{formatoQuetzales(m.facturado)}</td>
                <td className="py-1 text-right">{formatoQuetzales(m.cobrado)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

function BarrasTop({ titulo, detalle, filas, unidad }: { titulo: string; detalle: string; filas: TopVenta[]; unidad: (f: TopVenta) => string }) {
  const max = Math.max(1, ...filas.map((f) => f.monto));
  return (
    <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5">
      <h3 className="text-sm font-semibold">{titulo}</h3>
      <p className="mb-3 text-xs text-stone-500">{detalle}</p>
      {filas.length === 0 ? (
        <p className="py-6 text-center text-sm text-stone-500">Sin facturas en el periodo.</p>
      ) : (
        <ol className="flex flex-col gap-2.5">
          {filas.map((f, i) => (
            <li key={f.id} title={`${f.nombre}: ${formatoQuetzales(f.monto)} · ${unidad(f)}`} className="grid grid-cols-[minmax(0,9rem)_1fr] items-center gap-3 text-sm sm:grid-cols-[minmax(0,12rem)_1fr]">
              <span className="truncate text-stone-700">
                <span className="mr-1.5 text-xs text-stone-400 tabular-nums">{i + 1}</span>
                {f.nombre}
              </span>
              <span className="flex min-w-0 items-center gap-2">
                <span className="h-3 rounded-r-[4px]" style={{ width: `${Math.max((f.monto / max) * 100, 1)}%`, maxWidth: "calc(100% - 5.5rem)", backgroundColor: COLOR }} />
                <span className="shrink-0 text-xs font-medium text-stone-800 tabular-nums">{quetzalesCorto(f.monto)}</span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
