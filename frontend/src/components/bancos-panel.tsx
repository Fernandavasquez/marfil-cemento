"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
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
  /** El formulario de banco nuevo está a la vista. */
  const [agregando, setAgregando] = useState(false);
  const historial = useRef<HTMLDivElement>(null);
  // Sin elegir ninguno se muestra el primero activo.
  const conHistorial = bancos.find((b) => b.id === abierto) ?? bancos.find((b) => b.activo) ?? bancos[0];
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
    setAgregando(false);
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
  const conFormulario = puedeGestionar && (agregando || !!editando);

  function verHistorial(b: Banco) {
    setAbierto(b.id);
    historial.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div className="flex flex-col gap-6">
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

      <div className="flex flex-wrap items-center gap-3">
        {conSaldo.length > 1 && (
          <p className="text-sm text-stone-600">
            Total en bancos <strong className="ml-1 text-lg font-semibold text-stone-900 tabular-nums">{formatoQuetzales(totalSaldos)}</strong>
          </p>
        )}
        <div className="ml-auto flex gap-2">
          <ExportarBoton cantidad={bancos.length} reporte={() => reporteBancos(bancos)} />
          {puedeGestionar && !conFormulario && (
            <button
              type="button"
              onClick={() => {
                limpiar();
                setAgregando(true);
              }}
              className="rounded-md bg-stone-800 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700"
            >
              + Agregar banco
            </button>
          )}
        </div>
      </div>

      {exito && (
        <p role="status" className="rounded-md border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">{exito}</p>
      )}
      {error && (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
      )}

      {conFormulario && (
        <section className="rounded-xl border border-amber-300 bg-white p-5 shadow-sm ring-2 ring-amber-100">
          <h2 className="mb-4 text-lg font-semibold">{editando ? `Editar ${editando.nombre}` : "Nuevo banco"}</h2>
          <form onSubmit={onSubmit} className="grid grid-cols-1 items-end gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className={etiqueta}>
              Nombre
              <input autoFocus value={nombre} onChange={(e) => setNombre(e.target.value)} required maxLength={40} placeholder="Ej. Banco Industrial" className={input} />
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
            <div className="flex justify-end gap-3 sm:col-span-full">
              <button type="button" onClick={limpiar} className="rounded-md border border-stone-300 px-4 py-2 text-sm text-stone-700 hover:bg-stone-100">
                Cancelar
              </button>
              <button type="submit" disabled={guardando} className="rounded-md bg-stone-800 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700 disabled:opacity-50">
                {guardando ? "Guardando…" : editando ? "Guardar cambios" : "Agregar banco"}
              </button>
            </div>
          </form>
        </section>
      )}

      {cargando ? (
        <p className="rounded-xl border border-stone-200 bg-white px-4 py-8 text-center text-sm text-stone-500">Cargando…</p>
      ) : bancos.length === 0 ? (
        <p className="rounded-xl border border-stone-200 bg-white px-4 py-8 text-center text-sm text-stone-500">Aún no hay bancos registrados.</p>
      ) : (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {bancos.map((b) => {
            const elegido = conHistorial?.id === b.id;
            return (
              <li key={b.id} className={`flex flex-col gap-4 rounded-xl border bg-white p-5 shadow-sm ${elegido && bancos.length > 1 ? "border-stone-800 ring-1 ring-stone-800" : "border-stone-200"} ${b.activo ? "" : "opacity-70"}`}>
                <div className="flex items-start gap-3">
                  <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-800">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" className="size-5">
                      <path d="M3 10h18M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 21h18M12 3l9 5H3l9-5Z" />
                    </svg>
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-semibold">{b.nombre}</h2>
                    <p className={`truncate text-xs text-stone-500 ${b.cuenta ? "font-mono" : ""}`}>{b.cuenta || "Sin cuenta"}</p>
                  </div>
                  {!b.activo && <span className="rounded-full bg-stone-200 px-2 py-0.5 text-xs font-medium text-stone-600">Desactivado</span>}
                </div>

                <div>
                  <p className="text-xs text-stone-500">Saldo</p>
                  {b.saldo !== null ? (
                    <p className={`text-2xl font-semibold tabular-nums ${b.saldo < 0 ? "text-red-700" : ""}`}>{formatoQuetzales(b.saldo)}</p>
                  ) : (
                    <p className="text-2xl font-semibold text-stone-400">Sin anotar</p>
                  )}
                </div>

                <div className="mt-auto flex flex-wrap gap-2">
                  {puedeGestionar && b.activo && (
                    <button
                      type="button"
                      onClick={() => setPoniendoSaldo(b)}
                      className={`rounded-md px-3 py-1.5 text-sm ${b.saldo === null ? "bg-amber-600 font-medium text-white hover:bg-amber-700" : "border border-stone-300 text-stone-700 hover:bg-stone-100"}`}
                    >
                      {b.saldo === null ? "Poner el saldo" : "Corregir el saldo"}
                    </button>
                  )}
                  {bancos.length > 1 && (
                    <button type="button" onClick={() => verHistorial(b)} aria-pressed={elegido} className="rounded-md border border-stone-300 px-3 py-1.5 text-sm text-stone-700 hover:bg-stone-100">
                      Ver historial
                    </button>
                  )}
                </div>

                {puedeGestionar && (
                  <div className="flex gap-4 border-t border-stone-100 pt-3 text-xs">
                    <button type="button" onClick={() => empezarEdicion(b)} className="font-medium text-stone-700 hover:underline">
                      Editar
                    </button>
                    <button type="button" onClick={() => alternarActivo(b)} className="text-stone-600 hover:underline">
                      {b.activo ? "Desactivar" : "Activar"}
                    </button>
                    {puedeEliminar && (
                      <button type="button" onClick={() => eliminar(b)} className="ml-auto text-red-600 hover:underline">
                        Eliminar
                      </button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <div ref={historial} className="scroll-mt-20">
        {conHistorial && (
          <BancoHistorial key={`${conHistorial.id}-${version}`} banco={conHistorial} puedeRegistrar={puedeGestionar} puedeAnular={puedeEliminar} onCambio={cargar} />
        )}
      </div>
    </div>
  );
}
