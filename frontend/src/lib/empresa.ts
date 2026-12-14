/** Datos de la empresa que usan las pantallas y los reportes. */
export const EMPRESA = "El Marfil Surtimateriales";

/** Si existe este archivo en frontend/public, se usa como logotipo. */
const LOGO_URL = "/logo.png";

export interface Logo {
  dataUrl: string;
  formato: "png" | "jpeg";
  ancho: number;
  alto: number;
}

let pendiente: Promise<Logo | null> | null = null;

/** Logo recortado y listo para usar; null si no existe /logo.png. Se carga una sola vez. */
export function cargarLogo(): Promise<Logo | null> {
  pendiente ??= leerLogo();
  return pendiente;
}

/**
 * Quita los márgenes blancos o transparentes del logo (p. ej. si viene en una hoja
 * completa) y lo reduce a un tamaño razonable para el reporte.
 */
function recortarMargenes(imagen: HTMLImageElement): Logo | null {
  const lienzo = document.createElement("canvas");
  const ctx = typeof lienzo.getContext === "function" ? lienzo.getContext("2d") : null;
  if (!ctx) return null;
  const ancho = imagen.naturalWidth;
  const alto = imagen.naturalHeight;
  lienzo.width = ancho;
  lienzo.height = alto;
  ctx.drawImage(imagen, 0, 0);
  const { data } = ctx.getImageData(0, 0, ancho, alto);
  let arriba = alto, abajo = -1, izquierda = ancho, derecha = -1;
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      const i = (y * ancho + x) * 4;
      const vacio = data[i + 3] < 16 || (data[i] > 240 && data[i + 1] > 240 && data[i + 2] > 240);
      if (vacio) continue;
      if (y < arriba) arriba = y;
      if (y > abajo) abajo = y;
      if (x < izquierda) izquierda = x;
      if (x > derecha) derecha = x;
    }
  }
  if (abajo < 0) return null;
  const anchoRecorte = derecha - izquierda + 1;
  const altoRecorte = abajo - arriba + 1;
  // Máximo 600 px de ancho: suficiente para imprimir y mantiene liviano el archivo.
  const escala = Math.min(1, 600 / anchoRecorte);
  const salida = document.createElement("canvas");
  salida.width = Math.round(anchoRecorte * escala);
  salida.height = Math.round(altoRecorte * escala);
  salida.getContext("2d")!.drawImage(imagen, izquierda, arriba, anchoRecorte, altoRecorte, 0, 0, salida.width, salida.height);
  return { dataUrl: salida.toDataURL("image/png"), formato: "png" as const, ancho: salida.width, alto: salida.height };
}

/** Logo como data URL, con su tamaño; null si no existe /logo.png. */
async function leerLogo(): Promise<Logo | null> {
  try {
    const respuesta = await fetch(LOGO_URL, { cache: "no-cache" });
    if (!respuesta.ok || !respuesta.headers.get("content-type")?.startsWith("image/")) return null;
    const blob = await respuesta.blob();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const lector = new FileReader();
      lector.onload = () => resolve(String(lector.result));
      lector.onerror = reject;
      lector.readAsDataURL(blob);
    });
    const imagen = new Image();
    imagen.src = dataUrl;
    await imagen.decode();
    const recortado = recortarMargenes(imagen);
    if (recortado) return recortado;
    const formato = dataUrl.startsWith("data:image/jpeg") ? "jpeg" : "png";
    return { dataUrl, formato, ancho: imagen.naturalWidth, alto: imagen.naturalHeight };
  } catch {
    return null;
  }
}

