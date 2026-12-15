import { CONSUMIDOR_FINAL } from './entities/cliente.entity.js';

/** Quita espacios, guiones y puntos y pasa a mayúsculas; "CF", "c/f" o "C.F." quedan como C/F. */
export function normalizarNit(valor: string): string {
  const limpio = valor.toUpperCase().replace(/[\s.-]/g, '');
  return limpio === 'CF' || limpio === 'C/F' ? CONSUMIDOR_FINAL : limpio;
}

/**
 * Valida un NIT ya normalizado. Acepta:
 * - C/F (consumidor final);
 * - un CUI de 13 dígitos (la SAT lo acepta como NIT);
 * - un NIT con su dígito verificador (0-9 o K), calculado con módulo 11.
 */
export function nitValido(nit: string): boolean {
  if (nit === CONSUMIDOR_FINAL) return true;
  if (/^\d{13}$/.test(nit)) return true;
  if (!/^\d{1,12}[\dK]$/.test(nit)) return false;
  const cuerpo = nit.slice(0, -1);
  const verificador = nit.slice(-1);
  let suma = 0;
  for (let i = 0; i < cuerpo.length; i++) {
    suma += Number(cuerpo[cuerpo.length - 1 - i]) * (i + 2);
  }
  const calculado = (11 - (suma % 11)) % 11;
  return verificador === (calculado === 10 ? 'K' : String(calculado));
}
