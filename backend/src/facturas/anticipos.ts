/** Un pago recibido al salir el material, antes de que exista la factura. */
export interface Anticipo {
  id: string;
  monto: number;
}

export interface AplicacionAnticipo {
  id: string;
  /** Lo que pasa a la factura. */
  monto: number;
  /** Lo que sigue como anticipo de la salida, para la siguiente factura. */
  resto: number;
}

const centavos = (v: number) => Math.round(v * 100);

/** Aplica los anticipos a la factura, en el orden recibido, sin pasar de su total. */
export function aplicarAnticipos(total: number, anticipos: Anticipo[]): AplicacionAnticipo[] {
  let falta = centavos(total);
  const aplicados: AplicacionAnticipo[] = [];
  for (const a of anticipos) {
    if (falta <= 0) break;
    const monto = Math.min(falta, centavos(a.monto));
    aplicados.push({ id: a.id, monto: monto / 100, resto: (centavos(a.monto) - monto) / 100 });
    falta -= monto;
  }
  return aplicados;
}
