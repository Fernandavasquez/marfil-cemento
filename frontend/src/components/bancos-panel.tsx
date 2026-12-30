"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { bancosApi, type Banco } from "@/lib/api";
import { formatoQuetzales, hoyLocal } from "@/lib/formato";
import { CampoDinero } from "./campo-dinero";
import { BancoHistorial, MovimientoDialogo } from "./banco-historial";
import { useConfirmar } from "./confirmar-dialogo";
import { ExportarBoton } from "./exportar-boton";
import { reporteBancos } from "@/lib/reportes";
import { useUsuario } from "./sesion";

export function BancosPanel() {
  const usuario = useUsuario();
  const puedeGestionar = usuario?.rol === "admin" || usuario?.rol === "secretaria";
  const puedeEliminar = usuario?.rol === "admin";
  const [confirmar, dialogo] = useConfirmar();

  const [bancos, setBancos] = useState<Banco[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exito, setExito] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [editando, setEditando] = useState<Banco | null>(null);
  const [nombre, setNombre] = useState("");
  const [cuenta, setCuenta] = useState("");
  /** Saldo con el que se agrega un banco nuevo (opcional). */
  const [saldoInicial, setSaldoInicial] = useState("");
  const [poniendoSaldo, setPoniendoSaldo] = useState<Banco | null>(null);
  /** Cambia al poner un saldo desde la lista, para releer el historial abierto. */
  const [version, setVersion] = useState(0);
  const [abierto, setAbierto] = useState<string | null>(null);
  const conHistorial = bancos.find((b) => b.id === abierto);
  const conSaldo = bancos.filter((b) => b.saldo !== null);
  const totalSaldos = conSaldo.reduce((c, b) => c + Math.round((b.saldo ?? 0) * 100), 0) / 100;

  const cargar = useCallback(async () => {
    try {
      setBancos(await bancosApi.listar());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al cargar los bancos");
    }
  }, []);

  useEffect(() => {
    let activo = true;
    bancosApi
      .listar()
      .then((data) => {
        if (activo) setBancos(data);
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
  }, []);

  function limpiar() {
    setEditando(null);
    setNombre("");
    setCuenta("");
    setSaldoInicial("");
  }

  function empezarEdicion(b: Banco) {
    setEditando(b);
    setNombre(b.nombre);
    setCuenta(b.cuenta);
    setError(null);
    setExito(null);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const datos = { nombre: nombre.trim(), cuenta: cuenta.trim() };
    let avisoSaldo: string | null = null;
    setGuardando(true);
    try {
      if (editando) {
        await bancosApi.actualizar(editando.id, datos);
        setExito(`Banco ${datos.nombre} actualizado.`);
      } else {
        const nuevo = await bancosApi.crear(datos);
        setExito(`Banco ${datos.nombre} agregado.`);
        if (saldoInicial) {
          try {
            await bancosApi.registrarMovimiento(nuevo.id, { tipo: "saldo", fecha: hoyLocal(), monto: Number(saldoInicial) });
          } catch (e) {
            // El banco ya existe: no se repite el alta, solo falta su saldo.
            avisoSaldo = `El saldo no se guardó: ${e instanceof Error ? e.message : "error"}. Usa «Poner el saldo» en la lista.`;
          }
        }
      }
      setError(avisoSaldo);
      limpiar();
      await cargar();
    } catch (e) {
      setExito(null);
      setError(e instanceof Error ? e.message : "Error al guardar");
    } finally {
      setGuardando(false);
    }
  }

  async function alternarActivo(b: Banco) {
    const ok = await confirmar(
      b.activo
        ? {
            titulo: `Desactivar ${b.nombre}`,
            mensaje: "Ya no aparecerá como opción al registrar notas de entrada. Puedes volver a activarlo cuando quieras.",
            confirmar: "Desactivar",
          }
        : {
            titulo: `Activar ${b.nombre}`,
            mensaje: "Volverá a aparecer como opción al registrar notas de entrada.",
            confirmar: "Activar",
          },
    );
    if (!ok) return;
    try {
      await bancosApi.actualizar(b.id, { activo: !b.activo });
      setError(null);
      setExito(`${b.nombre} ${b.activo ? "desactivado" : "activado"}.`);
      await cargar();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al actualizar");
    }
  }

  async function eliminar(b: Banco) {
    const ok = await confirmar({
      titulo: `Eliminar el banco ${b.nombre}`,
      mensaje: "Se borrará para siempre y no se puede deshacer. Si ya tiene pedidos, cobros o movimientos no se podrá eliminar: desactívalo en su lugar.",
      confirmar: "Eliminar",
      peligro: true,
    });
    if (!ok) return;
    try {
      await bancosApi.eliminar(b.id);
      setError(null);
      setExito(`Banco ${b.nombre} eliminado.`);
      if (editando?.id === b.id) limpiar();
      await cargar();
    } catch (e) {
      setExito(null);
      setError(e instanceof Error ? e.message : "Error al eliminar");
    }
  }

  const input =
    "w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm focus:border-stone-500 focus:outline-none";
  const etiqueta = "flex flex-col gap-1 text-xs font-medium text-stone-600";

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[22rem_1fr] lg:items-start">
      {dialogo}
      {poniendoSaldo && (
        <MovimientoDialogo
          banco={poniendoSaldo}
          saldo={poniendoSaldo.saldo}
          esSaldo
          onCerrar={() => setPoniendoSaldo(null)}
          onGuardado={() => {
            setError(null);
            setExito(`Saldo de ${poniendoSaldo.nombre} guardado.`);
            setPoniendoSaldo(null);
            setVersion((v) => v + 1);
            void cargar();
          }}
        />
      )}
      {puedeGestionar && (
        <section
          className={`rounded-xl border bg-white p-6 shadow-sm ${editando ? "border-amber-300 ring-2 ring-amber-100" : "border-stone-200"}`}
        >
          <h2 className="mb-4 text-lg font-semibold">{editando ? `Editar ${editando.nombre}` : "Nuevo banco"}</h2>
          <form onSubmit={onSubmit} className="flex flex-col gap-4">
            <label className={etiqueta}>
              Nombre
              <input value={nombre} onChange={(e) => setNombre(e.target.value)} required maxLength={40} placeholder="Ej. Banco Industrial" className={input} />
            </label>
            <label className={etiqueta}>
              Número de cuenta
              <input value={cuenta} onChange={(e) => setCuenta(e.target.value)} required maxLength={40} placeholder="Ej. 000-007927-7" className={input} />
            </label>
            {!editando && (
              <label className={etiqueta}>
                Saldo actual (opcional)
                <CampoDinero value={saldoInicial} onChange={setSaldoInicial} placeholder="0.00" className={input} />
              </label>
            )}
            <div className="flex gap-3">
              <button
                type="submit"
                disabled={guardando}
                className="flex-1 rounded-md bg-stone-800 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700 disabled:opacity-50"
              >
                {guardando ? "Guardando…" : editando ? "Guardar cambios" : "Agregar banco"}
              </button>
              {editando && (
                <button type="button" onClick={limpiar} className="rounded-md border border-stone-300 px-4 py-2 text-sm text-stone-700 hover:bg-stone-100">
                  Cancelar
                </button>
              )}
            </div>
          </form>
        </section>
      )}

      <section className="flex min-w-0 flex-col gap-3">
        {exito && (
          <p role="status" className="rounded-md border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">{exito}</p>
        )}
        {error && (
          <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
        )}

        <div className="flex justify-end">
          <ExportarBoton cantidad={bancos.length} reporte={() => reporteBancos(bancos)} />
        </div>
        <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
              <tr>
                <th className="px-4 py-3">Banco y cuenta</th>
                <th className="px-4 py-3 text-right">Saldo</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {cargando ? (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-stone-500">Cargando…</td>
                </tr>
              ) : bancos.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-stone-500">Aún no hay bancos registrados.</td>
                </tr>
              ) : (
                bancos.map((b) => (
                  <tr key={b.id} className={`border-b border-stone-100 last:border-0 ${b.activo ? "" : "text-stone-400"} ${editando?.id === b.id ? "bg-amber-50" : ""}`}>
                    <td className="px-4 py-3">
                      <div className="font-medium">{b.nombre}</div>
                      <div className={`text-xs whitespace-nowrap text-stone-500 ${b.cuenta ? "font-mono" : ""}`}>{b.cuenta || "Sin cuenta"}</div>
                    </td>
                    <td className={`px-4 py-3 text-right font-medium whitespace-nowrap tabular-nums ${b.saldo !== null && b.saldo < 0 ? "text-red-700" : ""}`}>
                      {b.saldo !== null && <div>{formatoQuetzales(b.saldo)}</div>}
                      {puedeGestionar && b.activo ? (
                        <button
                          type="button"
                          onClick={() => setPoniendoSaldo(b)}
                          className={b.saldo === null ? "rounded-md bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-700" : "text-xs font-normal text-stone-500 underline hover:text-stone-800"}
                        >
                          {b.saldo === null ? "Poner el saldo" : "Corregir el saldo"}
                        </button>
                      ) : (
                        b.saldo === null && <span className="font-normal text-stone-400">Sin anotar</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {b.activo ? (
                        <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800">Activo</span>
                      ) : (
                        <span className="rounded-full bg-stone-200 px-2 py-0.5 text-xs font-medium text-stone-600">Desactivado</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex flex-wrap justify-end gap-x-3 gap-y-1 whitespace-nowrap">
                        <button onClick={() => setAbierto(b.id)} className="text-xs font-medium text-amber-700 hover:underline">
                          Ver historial
                        </button>
                        {puedeGestionar && (
                          <>
                            <button onClick={() => empezarEdicion(b)} className="text-xs font-medium text-stone-800 hover:underline">
                              Editar
                            </button>
                            <button onClick={() => alternarActivo(b)} className="text-xs text-stone-500 hover:underline">
                              {b.activo ? "Desactivar" : "Activar"}
                            </button>
                            {puedeEliminar && (
                              <button onClick={() => eliminar(b)} className="text-xs text-red-600 hover:underline">
                                Eliminar
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {conSaldo.length > 1 && (
              <tfoot className="border-t border-stone-200 bg-stone-50 font-medium">
                <tr>
                  <td className="px-4 py-3">Total en bancos</td>
                  <td className="px-4 py-3 text-right whitespace-nowrap tabular-nums">{formatoQuetzales(totalSaldos)}</td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </section>

      {conHistorial && (
        <div className="min-w-0 lg:col-span-2">
          <BancoHistorial key={`${conHistorial.id}-${version}`} banco={conHistorial} puedeRegistrar={puedeGestionar} puedeAnular={puedeEliminar} onCambio={cargar} onCerrar={() => setAbierto(null)} />
        </div>
      )}
    </div>
  );
}
