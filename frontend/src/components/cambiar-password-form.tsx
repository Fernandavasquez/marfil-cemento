"use client";

import { FormEvent, useId, useState } from "react";
import { authApi } from "@/lib/api";

/** 0 vacía · 1 débil · 2 regular · 3 fuerte. Orientativo: el servidor solo exige 8 caracteres. */
export function fuerzaPassword(p: string): 0 | 1 | 2 | 3 {
  if (!p) return 0;
  const tipos = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(p)).length;
  const repetida = /^(.)\1+$/.test(p) || /^(?:0123|1234|2345|3456|4567|5678|6789|abcd|qwer|pass|contra)/i.test(p);
  if (p.length < 8 || repetida) return 1;
  if (p.length >= 12 && tipos >= 3) return 3;
  if (p.length >= 10 || tipos >= 3) return 2;
  return 1;
}

const FUERZA = [
  null,
  { texto: "Débil", barra: "w-1/3 bg-red-500", color: "text-red-700" },
  { texto: "Regular", barra: "w-2/3 bg-amber-500", color: "text-amber-700" },
  { texto: "Fuerte", barra: "w-full bg-green-600", color: "text-green-700" },
] as const;

export function CambiarPasswordForm() {
  const [actual, setActual] = useState("");
  const [nueva, setNueva] = useState("");
  const [confirmar, setConfirmar] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [exito, setExito] = useState(false);
  const [enviando, setEnviando] = useState(false);

  const fuerza = FUERZA[fuerzaPassword(nueva)];
  const corta = nueva.length > 0 && nueva.length < 8;
  const igualActual = nueva.length > 0 && nueva === actual;
  const noCoinciden = confirmar.length > 0 && confirmar !== nueva;
  const coinciden = confirmar.length > 0 && confirmar === nueva;
  const listo = actual && nueva.length >= 8 && !igualActual && coinciden;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!listo) return;
    setEnviando(true);
    setError(null);
    setExito(false);
    try {
      await authApi.cambiarPassword(actual, nueva);
      setActual("");
      setNueva("");
      setConfirmar("");
      setExito(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cambiar la contraseña");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <CampoPassword etiqueta="Contraseña actual" valor={actual} onCambio={setActual} autoComplete="current-password" />

      <CampoPassword
        etiqueta="Nueva contraseña"
        valor={nueva}
        onCambio={setNueva}
        autoComplete="new-password"
        invalido={corta || igualActual}
      >
        {fuerza ? (
          <div className="flex items-center gap-2" aria-live="polite">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-stone-100" aria-hidden>
              <div className={`h-full rounded-full transition-all ${fuerza.barra}`} />
            </div>
            <span className={`w-14 text-right text-xs font-medium ${fuerza.color}`}>{fuerza.texto}</span>
          </div>
        ) : null}
        <span className={`text-xs ${corta || igualActual ? "text-red-700" : "text-stone-500"}`}>
          {igualActual
            ? "Debe ser distinta de la actual"
            : corta
              ? `Faltan ${8 - nueva.length} caracter${8 - nueva.length === 1 ? "" : "es"} (mínimo 8)`
              : "Mínimo 8 caracteres. Mejor si mezclas mayúsculas, números y símbolos."}
        </span>
      </CampoPassword>

      <CampoPassword
        etiqueta="Confirmar nueva contraseña"
        valor={confirmar}
        onCambio={setConfirmar}
        autoComplete="new-password"
        invalido={noCoinciden}
      >
        {noCoinciden && <span className="text-xs text-red-700">No coinciden</span>}
        {coinciden && <span className="text-xs text-green-700">✓ Coinciden</span>}
      </CampoPassword>

      {error && (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}
      {exito && (
        <p role="status" className="rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">
          Contraseña actualizada. Úsala la próxima vez que inicies sesión.
        </p>
      )}
      <button
        type="submit"
        disabled={enviando || !listo}
        className="mt-2 rounded-md bg-stone-800 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {enviando ? "Guardando…" : "Cambiar contraseña"}
      </button>
    </form>
  );
}

function CampoPassword({
  etiqueta,
  valor,
  onCambio,
  autoComplete,
  invalido = false,
  children,
}: {
  etiqueta: string;
  valor: string;
  onCambio: (v: string) => void;
  autoComplete: string;
  invalido?: boolean;
  children?: React.ReactNode;
}) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  return (
    <div className="flex flex-col gap-1 text-sm">
      <label htmlFor={id} className="font-medium text-stone-700">
        {etiqueta}
      </label>
      <div className="relative">
        <input
          id={id}
          type={visible ? "text" : "password"}
          value={valor}
          onChange={(e) => onCambio(e.target.value)}
          required
          maxLength={128}
          autoComplete={autoComplete}
          aria-invalid={invalido || undefined}
          className={`w-full rounded-md border bg-white py-2 pr-11 pl-3 text-sm focus:outline-none ${
            invalido ? "border-red-400 focus:border-red-500" : "border-stone-300 focus:border-stone-500"
          }`}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
          aria-pressed={visible}
          className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-md text-stone-500 hover:text-stone-800"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
            <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
            <circle cx="12" cy="12" r="3" />
            {visible && <path d="M3 3l18 18" />}
          </svg>
        </button>
      </div>
      {children}
    </div>
  );
}
