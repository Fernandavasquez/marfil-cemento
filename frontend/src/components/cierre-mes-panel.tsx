"use client";

import { useEffect, useState } from "react";
import { cierresApi, type EstadoMes } from "@/lib/api";
import { nombreMes } from "@/lib/control-mensual";
import { formatoFecha } from "@/lib/formato";
import { useConfirmar } from "./confirmar-dialogo";
import { useUsuario } from "./sesion";

export function CierreMesPanel() {
  const usuario = useUsuario();
  if (!usuario) return <p className="text-sm text-stone-500">Cargando…</p>;
  if (usuario.rol !== "admin") return <p className="text-sm text-stone-600">Solo el administrador puede cerrar meses.</p>;
  return <Contenido />;
}

const plural = (n: number, uno: string, varios: string) => `${n.toLocaleString("es-GT")} ${n === 1 ? uno : varios}`;

function Contenido() {
  const [meses, setMeses] = useState<EstadoMes[] | null>(null);
  const [recarga, setRecarga] = useState(0);
  const [trabajando, setTrabajando] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [exito, setExito] = useState<string | null>(null);
  const [confirmar, dialogo] = useConfirmar();

  useEffect(() => {
    let activo = true;
    cierresApi
      .estado()
      .then((m) => activo && setMeses(m))
      .catch((e) => activo && setError(e instanceof Error ? e.message : "No se pudo leer el estado de los meses"));
    return () => {
      activo = false;
    };
  }, [recarga]);

  async function cerrar(m: EstadoMes) {
    const anteriorAbierto = meses?.find((x) => x.mes < m.mes && x.terminado && !x.cierre && x.salidas + x.facturas + x.cobros + x.ajustes > 0);
    const ok = await confirmar({
      titulo: `Cerrar ${nombreMes(m.mes)}`,
      mensaje: (
        <>
          Desde ahora no se podrá registrar ni anular nada con fecha en {nombreMes(m.mes)} ni en los meses anteriores, y sus números quedan guardados tal como están. Revisa antes el Control mensual y las cuentas por cobrar.
          {anteriorAbierto && (
            <span className="mt-2 block text-amber-800">Ojo: {nombreMes(anteriorAbierto.mes)} sigue abierto y también quedará bloqueado.</span>
          )}
        </>
      ),
      confirmar: "Cerrar el mes",
    });
    if (!ok) return;
    await hacer(m.mes, () => cierresApi.cerrar(m.mes), `${nombreMes(m.mes)} quedó cerrado.`);
  }

  async function reabrir(m: EstadoMes) {
    const ok = await confirmar({
      titulo: `Reabrir ${nombreMes(m.mes)}`,
      mensaje: "Se podrán volver a registrar y anular cosas con fecha en ese mes, y los números del mes pueden cambiar. Queda anotado en la bitácora. Ciérralo otra vez cuando termines de corregir.",
      confirmar: "Reabrir",
      peligro: true,
    });
    if (!ok) return;
    await hacer(m.mes, () => cierresApi.reabrir(m.mes), `${nombreMes(m.mes)} quedó abierto otra vez.`);
  }

  async function hacer(mes: string, accion: () => Promise<unknown>, mensaje: string) {
    setTrabajando(mes);
    setError(null);
    setExito(null);
    try {
      await accion();
      setExito(mensaje);
      setRecarga((r) => r + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo hacer el cambio");
    } finally {
      setTrabajando(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {dialogo}
      {exito && <p role="status" className="rounded-md border border-green-200 bg-green-50 px-4 py-2 text-sm text-green-800">{exito}</p>}
      {error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}

      <div className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="border-b border-stone-200 bg-stone-50 text-left text-stone-600">
            <tr>
              <th className="px-4 py-3">Mes</th>
              <th className="px-4 py-3">Movimientos</th>
              <th className="px-4 py-3">Estado</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {!meses ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-stone-500">Cargando…</td>
              </tr>
            ) : (
              meses.map((m) => {
                const hubo = m.salidas + m.facturas + m.cobros + m.ajustes;
                return (
                  <tr key={m.mes} className="border-b border-stone-100 last:border-0">
                    <td className="px-4 py-3 font-medium capitalize">{nombreMes(m.mes)}</td>
                    <td className="px-4 py-3 text-stone-600">
                      {hubo
                        ? [
                            m.salidas && plural(m.salidas, "salida", "salidas"),
                            m.facturas && plural(m.facturas, "factura", "facturas"),
                            m.cobros && plural(m.cobros, "cobro", "cobros"),
                            m.ajustes && plural(m.ajustes, "ajuste", "ajustes"),
                          ]
                            .filter(Boolean)
                            .join(" · ")
                        : <span className="text-stone-400">Sin movimientos</span>}
                    </td>
                    <td className="px-4 py-3">
                      {m.cierre ? (
                        <>
                          <span className="rounded-full bg-stone-800 px-2 py-0.5 text-xs font-medium text-white">🔒 Cerrado</span>
                          <div className="mt-1 text-xs text-stone-500">
                            por {m.cierre.cerradoPor.nombre} el {formatoFecha(m.cierre.cerradoEn)}
                          </div>
                        </>
                      ) : m.terminado ? (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">Abierto</span>
                      ) : (
                        <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800">Mes en curso</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {m.cierre ? (
                        <button type="button" disabled={trabajando === m.mes} onClick={() => reabrir(m)} className="text-xs text-red-600 hover:underline disabled:opacity-50">
                          Reabrir
                        </button>
                      ) : m.terminado ? (
                        <button
                          type="button"
                          disabled={trabajando === m.mes}
                          onClick={() => cerrar(m)}
                          className="rounded-md bg-stone-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-stone-700 disabled:opacity-50"
                        >
                          {trabajando === m.mes ? "Cerrando…" : "Cerrar mes"}
                        </button>
                      ) : (
                        <span className="text-xs text-stone-400">Se cierra cuando termine</span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
