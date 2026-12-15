"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  bancosApi,
  FORMAS_PAGO,
  notasEntradaApi,
  productosApi,
  type Banco,
  type FormaPago,
  type NotaEntrada,
  type Producto,
} from "@/lib/api";
import { formatoQuetzales, hoyLocal } from "@/lib/formato";
import { CampoDinero } from "./campo-dinero";
import { ComboBuscar } from "./combo-buscar";
import { NotasTabla } from "./notas-tabla";
import { useUsuario } from "./sesion";

/** Mismo cálculo que el backend: enteros para evitar errores de coma flotante. */
function calcularSubtotal(cantidad: number, precio: number) {
  if (!Number.isFinite(cantidad) || !Number.isFinite(precio)) return 0;
  return Math.round((cantidad * Math.round(precio * 10_000)) / 100) / 100;
}

/** Cuántas notas recientes se muestran debajo del formulario. */
const RECIENTES = 5;
/** Igual que el límite del backend. */
const MAX_LINEAS = 30;

interface LineaForm {
  clave: number;
  productoId: string;
  cantidad: string;
  precio: string;
}

let siguienteClave = 1;
const lineaVacia = (): LineaForm => ({ clave: siguienteClave++, productoId: "", cantidad: "", precio: "" });

export function NotasEntradaPanel() {
  const usuario = useUsuario();
  const puedeRegistrar = usuario?.rol === "admin" || usuario?.rol === "secretaria";

  const [notas, setNotas] = useState<NotaEntrada[]>([]);
  const [productos, setProductos] = useState<Producto[]>([]);
  const [bancos, setBancos] = useState<Banco[]>([]);
  const [bancoId, setBancoId] = useState("");
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exito, setExito] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [lineas, setLineas] = useState<LineaForm[]>(() => [lineaVacia()]);

  const subtotales = useMemo(
    () => lineas.map((l) => calcularSubtotal(Number(l.cantidad), Number(l.precio))),
    [lineas],
  );
  // Suma en centavos, igual que el backend.
  const total = subtotales.reduce((c, s) => c + Math.round(s * 100), 0) / 100;

  function cambiarLinea(clave: number, cambios: Partial<LineaForm>) {
    setLineas((actuales) =>
      actuales.map((l) => {
        if (l.clave !== clave) return l;
        const nueva = { ...l, ...cambios };
        // Al elegir la materia prima, propone su precio de costo si aún no hay precio.
        if (cambios.productoId && !l.precio) {
          const producto = productos.find((p) => p.id === cambios.productoId);
          if (producto) nueva.precio = producto.precioCompra.toFixed(2);
        }
        return nueva;
      }),
    );
  }

  function quitarLinea(clave: number) {
    setLineas((actuales) => actuales.filter((l) => l.clave !== clave));
  }

  const recargar = useCallback(async () => {
    try {
      setNotas((await notasEntradaApi.listar()).slice(0, RECIENTES));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al cargar los pedidos");
    }
  }, []);

  useEffect(() => {
    let activo = true;
    notasEntradaApi
      .listar()
      .then((data) => {
        if (activo) setNotas(data.slice(0, RECIENTES));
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

  useEffect(() => {
    if (!puedeRegistrar) return;
    let activo = true;
    productosApi
      .listar()
      .then((data) => {
        if (activo) setProductos(data.filter((p) => p.activo));
      })
      .catch(() => undefined);
    bancosApi
      .listar()
      .then((data) => {
        if (activo) setBancos(data.filter((b) => b.activo));
      })
      .catch(() => undefined);
    return () => {
      activo = false;
    };
  }, [puedeRegistrar]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const numeroPedido = String(data.get("numeroPedido")).trim();
    setGuardando(true);
    setExito(null);
    try {
      await notasEntradaApi.crear({
        numeroPedido,
        fechaPedido: String(data.get("fechaPedido")),
        lineas: lineas.map((l) => ({
          productoId: l.productoId,
          cantidad: Number(l.cantidad),
          precioUnitario: Number(l.precio),
        })),
        lugarEntrega: String(data.get("lugarEntrega")).trim(),
        formaPago: data.get("formaPago") as FormaPago,
        bancoId,
        cuenta: String(data.get("cuenta")).trim(),
        autorizacion: String(data.get("autorizacion")).trim(),
      });
      form.reset();
      setLineas([lineaVacia()]);
      setBancoId("");
      setError(null);
      // Actualiza los saldos: el banco acaba de pagar este pedido.
      bancosApi
        .listar()
        .then((data) => setBancos(data.filter((b) => b.activo)))
        .catch(() => undefined);
      setExito(`Pedido ${numeroPedido} registrado como pendiente.`);
      await recargar();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al guardar");
    } finally {
      setGuardando(false);
    }
  }

  const bancoElegido = bancos.find((b) => b.id === bancoId);
  const sinSaldo = bancoElegido !== undefined && total > bancoElegido.cantidad;

  const input =
    "rounded-md border border-stone-300 bg-white px-3 py-2 text-sm focus:border-stone-500 focus:outline-none";
  const etiqueta = "flex flex-col gap-1 text-xs font-medium text-stone-600";

  if (usuario && !puedeRegistrar) {
    return (
      <p className="rounded-md border border-stone-200 bg-white px-4 py-3 text-sm text-stone-700">
        Tu rol no registra notas de entrada. Puedes consultarlas en{" "}
        <Link href="/inventario-notas" className="font-medium underline">
          Inventario de notas
        </Link>
        .
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      {puedeRegistrar && (
        <section className="rounded-xl border border-stone-200 bg-white p-6 shadow-sm">
          <h2 className="mb-1 text-lg font-semibold">Nueva nota de entrada</h2>
          <p className="mb-4 text-sm text-stone-500">Proveedor: Cementos Progreso</p>
          <form onSubmit={onSubmit} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className={etiqueta}>
              N.º de pedido
              <input name="numeroPedido" required inputMode="numeric" pattern="\d{4,30}" title="Solo dígitos" placeholder="0112697063" className={input} />
            </label>
            <label className={etiqueta}>
              Fecha del pedido
              <input name="fechaPedido" type="date" required defaultValue={hoyLocal()} max={hoyLocal()} className={input} />
            </label>
            <label className={`${etiqueta} sm:col-span-2`}>
              Lugar de entrega
              <input name="lugarEntrega" required placeholder="RECOGE SN GABRIEL/QUETZALTENAN" className={input} />
            </label>

            <fieldset className="flex flex-col gap-3 rounded-lg border border-stone-200 p-4 sm:col-span-2 lg:col-span-4">
              <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-stone-500">Materia prima del pedido</legend>
              {lineas.map((l, i) => {
                const elegidasEnOtras = new Set(lineas.filter((o) => o.clave !== l.clave).map((o) => o.productoId));
                return (
                  <div key={l.clave} className="grid grid-cols-2 items-end gap-3 border-b border-stone-100 pb-3 last:border-0 last:pb-0 lg:grid-cols-[2rem_1fr_8rem_9rem_9rem_auto]">
                    <span className="hidden pb-2 text-sm font-medium text-stone-400 lg:block">{i + 1}.</span>
                    <label className={`${etiqueta} col-span-2 lg:col-span-1`}>
                      Materia prima
                      <ComboBuscar
                        required
                        valor={l.productoId}
                        onCambiar={(v) => cambiarLinea(l.clave, { productoId: v })}
                        placeholder={productos.length ? "Escribe el nombre o código" : "Primero registra materia prima"}
                        opciones={productos.map((p) => ({
                          valor: p.id,
                          texto: p.nombre,
                          detalle: p.codigo,
                          deshabilitada: elegidasEnOtras.has(p.id),
                        }))}
                        className={input}
                      />
                    </label>
                    <label className={etiqueta}>
                      Cantidad
                      <input type="number" min="1" step="1" required value={l.cantidad} onChange={(e) => cambiarLinea(l.clave, { cantidad: e.target.value })} placeholder="630" className={input} />
                    </label>
                    <label className={etiqueta}>
                      Precio c/u
                      <CampoDinero required decimales={4} value={l.precio} onChange={(v) => cambiarLinea(l.clave, { precio: v })} placeholder="74.48" className={input} />
                    </label>
                    <div className={etiqueta}>
                      Subtotal
                      <div className="rounded-md border border-stone-200 bg-stone-50 px-3 py-2 text-right text-sm font-medium tabular-nums text-stone-800">
                        {formatoQuetzales(subtotales[i])}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => quitarLinea(l.clave)}
                      disabled={lineas.length === 1}
                      title="Quitar esta línea"
                      className="rounded-md px-3 py-2 text-sm text-red-600 hover:bg-red-50 disabled:invisible"
                    >
                      Quitar
                    </button>
                  </div>
                );
              })}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setLineas((actuales) => [...actuales, lineaVacia()])}
                  disabled={lineas.length >= MAX_LINEAS || lineas.length >= productos.length}
                  className="rounded-md border border-dashed border-stone-400 px-3 py-1.5 text-sm text-stone-700 hover:bg-stone-50 disabled:opacity-40"
                >
                  + Agregar materia prima
                </button>
                <div className="text-sm text-stone-600">
                  Total del pedido:{" "}
                  <span className="text-lg font-semibold tabular-nums text-stone-900">{formatoQuetzales(total)}</span>
                </div>
              </div>
            </fieldset>

            <fieldset className="grid grid-cols-1 gap-3 rounded-lg border border-stone-200 p-4 sm:col-span-2 sm:grid-cols-2 lg:col-span-4 lg:grid-cols-4">
              <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-stone-500">Forma de pago</legend>
              <label className={etiqueta}>
                Tipo
                <select name="formaPago" required defaultValue="abasto" className={input}>
                  {FORMAS_PAGO.map((f) => (
                    <option key={f.valor} value={f.valor}>
                      {f.texto}
                    </option>
                  ))}
                </select>
              </label>
              <label className={etiqueta}>
                Banco
                <select required value={bancoId} onChange={(e) => setBancoId(e.target.value)} className={input}>
                  <option value="" disabled>
                    {bancos.length ? "Selecciona el banco" : "Primero registra un banco"}
                  </option>
                  {bancos.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.nombre} · {formatoQuetzales(b.cantidad)}
                    </option>
                  ))}
                </select>
                {bancos.length === 0 ? (
                  <Link href="/bancos" className="font-normal text-stone-500 underline">
                    Agregar bancos
                  </Link>
                ) : bancoElegido ? (
                  <span className={`font-normal ${sinSaldo ? "text-red-600" : "text-stone-500"}`}>
                    {sinSaldo
                      ? `No alcanza: faltan ${formatoQuetzales((Math.round(total * 100) - Math.round(bancoElegido.cantidad * 100)) / 100)}`
                      : `Quedarán ${formatoQuetzales((Math.round(bancoElegido.cantidad * 100) - Math.round(total * 100)) / 100)}`}
                  </span>
                ) : null}
              </label>
              <label className={etiqueta}>
                Cuenta
                <input name="cuenta" required placeholder="ABASTO CEMPRO 000-007927-7" className={input} />
              </label>
              <label className={etiqueta}>
                Autorización
                <input name="autorizacion" required placeholder="300072REQ0005371" className={input} />
              </label>
            </fieldset>

            <button
              type="submit"
              disabled={guardando || sinSaldo}
              className="rounded-md bg-stone-800 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700 disabled:opacity-50 sm:col-span-2 lg:col-span-4"
            >
              {guardando ? "Guardando…" : "Registrar nota de entrada"}
            </button>
          </form>
        </section>
      )}

      {exito && (
        <p role="status" className="rounded-md border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">{exito}</p>
      )}
      {error && (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
      )}

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-lg font-semibold">Últimas notas registradas</h2>
          <Link href="/inventario-notas" className="text-sm font-medium text-stone-700 hover:underline">
            Ver inventario completo →
          </Link>
        </div>
        <NotasTabla notas={notas} cargando={cargando} vacio="Aún no hay notas de entrada." />
      </section>
    </div>
  );
}
