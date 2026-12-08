"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { authApi, type Usuario } from "@/lib/api";

const SesionContext = createContext<Usuario | null>(null);

/** El usuario con sesión iniciada (null mientras carga). */
export function useUsuario() {
  return useContext(SesionContext);
}

export function SesionProvider({ children }: { children: React.ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null);

  useEffect(() => {
    let activo = true;
    authApi
      .perfil()
      .then((u) => {
        if (activo) setUsuario(u);
      })
      .catch(() => undefined); // un 401 ya redirige al login
    return () => {
      activo = false;
    };
  }, []);

  return (
    <SesionContext.Provider value={usuario}>{children}</SesionContext.Provider>
  );
}
