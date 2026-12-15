import { CONSUMIDOR_FINAL } from './entities/cliente.entity.js';

/** Quita espacios, guiones y puntos y pasa a mayúsculas; "CF", "c/f" o "C.F." quedan como C/F. */
export function normalizarNit(valor: string): string {
  const limpio = valor.toUpperCase().replace(/[\s.-]/g, '');
  return limpio === 'CF' || limpio === 'C/F' ? CONSUMIDOR_FINAL : limpio;
}

/**
 * Revisa solo la forma de un NIT ya normalizado (no el dígito verificador):
 * C/F, o de 1 a 13 dígitos con una K opcional al final.
 */
export function nitValido(nit: string): boolean {
  return nit === CONSUMIDOR_FINAL || /^\d{1,13}K?$/.test(nit);
}
