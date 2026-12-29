import { textoSalida, type LineaFacturada } from '../common/salidas-facturadas.js';

export interface SalidaARepartir {
  id: string;
  numero: number;
  lineas: LineaFacturada[];
}

export interface Reparto {
  lineaId: string;
  cantidad: number;
}

const cantidad = (n: number) => n.toLocaleString('es-GT');

/**
 * Reparte lo que cobra la factura entre las salidas marcadas, en el orden recibido (la más antigua
 * primero), sin pasar de lo que falta facturar en cada una. Devuelve el mensaje de error si no se puede.
 */
export function repartir(
  factura: { productoId: string; nombre: string; cantidad: number }[],
  salidas: SalidaARepartir[],
): { reparto: Reparto[] } | { error: string } {
  const completa = salidas.find((s) => s.lineas.every((l) => l.facturado >= l.cantidad));
  if (completa) return { error: `La salida ${textoSalida(completa.numero)} ya está facturada completa` };

  const reparto: Reparto[] = [];
  const cubiertas = new Set<string>();
  for (const f of factura) {
    let falta = f.cantidad;
    let disponible = 0;
    for (const s of salidas) {
      for (const l of s.lineas) {
        const pendiente = l.cantidad - l.facturado;
        if (l.productoId !== f.productoId || pendiente <= 0) continue;
        disponible += pendiente;
        const toma = Math.min(falta, pendiente);
        if (toma <= 0) continue;
        reparto.push({ lineaId: l.lineaId, cantidad: toma });
        cubiertas.add(s.id);
        falta -= toma;
      }
    }
    if (falta > 0) {
      return {
        error: disponible
          ? `De ${f.nombre} solo faltan ${cantidad(disponible)} por facturar en las salidas marcadas y la factura lleva ${cantidad(f.cantidad)}`
          : `Las salidas marcadas no tienen ${f.nombre} por facturar`,
      };
    }
  }
  const sobra = salidas.find((s) => !cubiertas.has(s.id));
  if (sobra) return { error: `La factura no alcanza a cubrir nada de la salida ${textoSalida(sobra.numero)}: desmárcala` };
  return { reparto };
}
