"use client";

import { useLayoutEffect, useRef, type InputHTMLAttributes } from "react";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> & {
  /** Valor sin formato, p. ej. "5000.5". Es lo que se envía al backend. */
  value: string;
  onChange: (valor: string) => void;
  /** Decimales que se pueden escribir (2 para quetzales, 4 para precios unitarios). */
  decimales?: number;
};

/** Deja solo dígitos y un punto, con el máximo de decimales: "Q5,0a00.123" → "5000.12". */
export function limpiarMonto(texto: string, decimales: number): string {
  let s = texto.replace(/[^\d.]/g, "");
  const punto = s.indexOf(".");
  if (punto >= 0) {
    s = decimales === 0 ? s.slice(0, punto) : s.slice(0, punto + 1) + s.slice(punto + 1).replace(/\./g, "").slice(0, decimales);
  }
  s = s.replace(/^0+(?=\d)/, "");
  return s.startsWith(".") ? `0${s}` : s;
}

/** "5000.5" → "5,000.5" (los decimales se dejan como se escribieron). */
export function formatearMonto(valor: string): string {
  if (!valor) return "";
  const [entero, decimal] = valor.split(".");
  const conComas = entero.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return decimal === undefined ? conComas : `${conComas}.${decimal}`;
}

/** Cuántos dígitos o puntos hay antes de la posición dada (las comas no cuentan). */
const significativos = (texto: string, hasta: number) => texto.slice(0, hasta).replace(/[^\d.]/g, "").length;

/**
 * Campo de dinero que se formatea mientras se escribe: "Q 5,000.00".
 * Al salir del campo completa al menos 2 decimales.
 */
export function CampoDinero({ value, onChange, decimales = 2, className = "", onBlur, ...resto }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  /** Posición del cursor contada en dígitos, para restaurarla tras formatear. */
  const cursor = useRef<number | null>(null);
  const mostrado = formatearMonto(value);

  useLayoutEffect(() => {
    const input = ref.current;
    if (cursor.current === null || !input || document.activeElement !== input) return;
    let contados = 0;
    let pos = 0;
    while (pos < mostrado.length && contados < cursor.current) {
      if (/[\d.]/.test(mostrado[pos])) contados++;
      pos++;
    }
    input.setSelectionRange(pos, pos);
    cursor.current = null;
  }, [mostrado]);

  return (
    <div className="relative w-full">
      <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-stone-500">Q</span>
      <input
        {...resto}
        ref={ref}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={mostrado}
        onChange={(e) => {
          const limpio = limpiarMonto(e.target.value, decimales);
          cursor.current = Math.min(significativos(e.target.value, e.target.selectionStart ?? e.target.value.length), limpio.length);
          onChange(limpio);
        }}
        onBlur={(e) => {
          if (value && decimales > 0) {
            const actuales = value.split(".")[1]?.length ?? 0;
            if (actuales < 2) onChange(Number(value).toFixed(Math.min(2, decimales)));
          }
          onBlur?.(e);
        }}
        className={`${className} w-full pl-7 text-right tabular-nums`}
      />
    </div>
  );
}
