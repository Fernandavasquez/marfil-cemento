"use client";

import { FormEvent, useState } from "react";
import { authApi } from "@/lib/api";

export function CambiarPasswordForm() {
  const [error, setError] = useState<string | null>(null);
  const [exito, setExito] = useState(false);
  const [enviando, setEnviando] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const actual = String(data.get("actual"));
    const nueva = String(data.get("nueva"));
    const confirmar = String(data.get("confirmar"));

    setExito(false);
    if (nueva !== confirmar) {
      setError("La nueva contraseña y su confirmación no coinciden");
      return;
    }

    setEnviando(true);
    setError(null);
    try {
      await authApi.cambiarPassword(actual, nueva);
      form.reset();
      setExito(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cambiar la contraseña");
    } finally {
      setEnviando(false);
    }
  }

  const input =
    "w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm focus:border-stone-500 focus:outline-none";

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium text-stone-700">Contraseña actual</span>
        <input name="actual" type="password" required autoComplete="current-password" className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium text-stone-700">Nueva contraseña</span>
        <input name="nueva" type="password" required minLength={8} autoComplete="new-password" className={input} />
        <span className="text-xs text-stone-500">Mínimo 8 caracteres</span>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium text-stone-700">Confirmar nueva contraseña</span>
        <input name="confirmar" type="password" required minLength={8} autoComplete="new-password" className={input} />
      </label>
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
        disabled={enviando}
        className="mt-2 rounded-md bg-stone-800 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700 disabled:opacity-50"
      >
        {enviando ? "Guardando…" : "Cambiar contraseña"}
      </button>
    </form>
  );
}
