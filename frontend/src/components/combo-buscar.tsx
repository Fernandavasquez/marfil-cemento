"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";

export interface OpcionCombo {
  valor: string;
  /** Lo que se ve en el campo al elegirla. */
  texto: string;
  /** Texto pequeño a la derecha (p. ej. código, existencia o NIT). */
  detalle?: string;
  /** Texto extra por el que también se puede buscar (p. ej. el código). */
  buscarTambien?: string;
  deshabilitada?: boolean;
}

/** Sin tildes ni mayúsculas, para que "camion" encuentre "Camión". */
const simple = (texto: string) =>
  texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * Lista desplegable que filtra mientras se escribe. Se maneja con el mouse o con el
 * teclado: ↑ ↓ para moverse, Enter para elegir y Esc para cerrar.
 */
export function ComboBuscar({
  opciones,
  valor,
  onCambiar,
  placeholder = "Escribe para buscar",
  vacio = "Nada coincide con lo escrito",
  required,
  className = "",
  ariaLabel,
  id,
}: {
  opciones: OpcionCombo[];
  valor: string;
  onCambiar: (valor: string) => void;
  placeholder?: string;
  vacio?: string;
  required?: boolean;
  className?: string;
  ariaLabel?: string;
  id?: string;
}) {
  const propio = useId();
  const idCampo = id ?? `combo-${propio}`;
  const idLista = `${idCampo}-lista`;
  const campo = useRef<HTMLInputElement>(null);
  const lista = useRef<HTMLUListElement>(null);
  const [abierto, setAbierto] = useState(false);
  /** Lo escrito; null mientras no se está buscando (se ve el texto elegido). */
  const [busqueda, setBusqueda] = useState<string | null>(null);
  const [activa, setActiva] = useState(0);

  const elegida = opciones.find((o) => o.valor === valor);
  const filtradas = useMemo(() => {
    const q = simple((busqueda ?? "").trim());
    if (!q) return opciones;
    const palabras = q.split(/\s+/);
    return opciones.filter((o) => {
      const donde = simple(`${o.texto} ${o.detalle ?? ""} ${o.buscarTambien ?? ""}`);
      return palabras.every((p) => donde.includes(p));
    });
  }, [opciones, busqueda]);

  // Validación del formulario: sin elegir, "required" no deja enviar.
  useEffect(() => {
    campo.current?.setCustomValidity(required && !valor ? "Elige una opción de la lista" : "");
  }, [required, valor]);

  // Mantiene visible la opción marcada con el teclado.
  useEffect(() => {
    if (!abierto) return;
    lista.current?.querySelector<HTMLElement>(`[data-indice="${activa}"]`)?.scrollIntoView({ block: "nearest" });
  }, [activa, abierto]);

  function abrir() {
    setAbierto(true);
    const i = filtradas.findIndex((o) => o.valor === valor);
    setActiva(i >= 0 ? i : 0);
  }

  function cerrar() {
    setAbierto(false);
    setBusqueda(null);
  }

  function elegir(o: OpcionCombo) {
    if (o.deshabilitada) return;
    onCambiar(o.valor);
    cerrar();
  }

  function mover(paso: 1 | -1) {
    if (!abierto) return abrir();
    if (filtradas.length === 0) return;
    let i = activa;
    // Salta las deshabilitadas.
    for (let n = 0; n < filtradas.length; n++) {
      i = (i + paso + filtradas.length) % filtradas.length;
      if (!filtradas[i].deshabilitada) break;
    }
    setActiva(i);
  }

  return (
    <div className="relative w-full">
      <input
        ref={campo}
        id={idCampo}
        type="text"
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={abierto}
        aria-controls={idLista}
        aria-autocomplete="list"
        aria-activedescendant={abierto && filtradas[activa] ? `${idLista}-${activa}` : undefined}
        autoComplete="off"
        value={busqueda ?? elegida?.texto ?? ""}
        placeholder={elegida ? elegida.texto : placeholder}
        onFocus={(e) => {
          abrir();
          e.target.select();
        }}
        onClick={() => !abierto && abrir()}
        onBlur={cerrar}
        onChange={(e) => {
          setBusqueda(e.target.value);
          setAbierto(true);
          setActiva(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            mover(1);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            mover(-1);
          } else if (e.key === "Enter" && abierto) {
            e.preventDefault();
            const o = filtradas[activa];
            if (o) elegir(o);
          } else if (e.key === "Escape" && abierto) {
            e.preventDefault();
            cerrar();
          } else if (e.key === "Tab" && abierto && busqueda) {
            // Al salir con Tab tras escribir, elige la primera que coincida.
            const o = filtradas.find((x) => !x.deshabilitada);
            if (o) onCambiar(o.valor);
          }
        }}
        className={`${className} pr-8`}
      />
      <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-stone-400">
        ▾
      </span>
      {abierto && (
        <ul
          ref={lista}
          id={idLista}
          role="listbox"
          // Evita que el clic en la lista quite el foco del campo antes de elegir.
          onMouseDown={(e) => e.preventDefault()}
          // El combo suele ir dentro de un <label>: sin esto, el clic en una opción también
          // "hace clic" en el campo y la lista se vuelve a abrir justo después de elegir.
          onClick={(e) => e.preventDefault()}
          className="absolute z-30 mt-1 max-h-72 w-full overflow-auto rounded-md border border-stone-200 bg-white py-1 text-sm shadow-lg"
        >
          {filtradas.length === 0 ? (
            <li className="px-3 py-2 text-stone-500">{vacio}</li>
          ) : (
            filtradas.map((o, i) => (
              <li
                key={o.valor}
                id={`${idLista}-${i}`}
                data-indice={i}
                role="option"
                aria-selected={o.valor === valor}
                aria-disabled={o.deshabilitada || undefined}
                onMouseEnter={() => setActiva(i)}
                onClick={() => elegir(o)}
                className={`flex items-baseline justify-between gap-3 px-3 py-2 ${
                  o.deshabilitada
                    ? "cursor-not-allowed text-stone-300"
                    : i === activa
                      ? "cursor-pointer bg-stone-100"
                      : "cursor-pointer"
                } ${o.valor === valor ? "font-semibold" : ""}`}
              >
                <span>{o.texto}</span>
                {o.detalle && <span className="shrink-0 text-xs text-stone-500">{o.detalle}</span>}
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
