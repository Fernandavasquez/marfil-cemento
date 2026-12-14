"use client";

import { useEffect, useState } from "react";
import { cargarLogo, EMPRESA, type Logo } from "@/lib/empresa";

/**
 * Logotipo de la empresa (frontend/public/logo.png), ya sin márgenes blancos.
 * Si no existe el archivo no muestra nada.
 */
export function LogoEmpresa({ className = "" }: { className?: string }) {
  const [logo, setLogo] = useState<Logo | null>(null);

  useEffect(() => {
    let activo = true;
    cargarLogo().then((l) => {
      if (activo) setLogo(l);
    });
    return () => {
      activo = false;
    };
  }, []);

  if (!logo) return null;
  // Imagen local ya procesada en el navegador (data URL): next/image no aporta aquí.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={logo.dataUrl} alt={`Logotipo de ${EMPRESA}`} className={className} />;
}
