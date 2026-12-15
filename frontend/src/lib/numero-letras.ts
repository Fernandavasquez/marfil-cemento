/** Montos en letras, como en las facturas: "MIL DOSCIENTOS QUETZALES CON 50/100". */

const UNIDADES = ["", "UNO", "DOS", "TRES", "CUATRO", "CINCO", "SEIS", "SIETE", "OCHO", "NUEVE", "DIEZ", "ONCE", "DOCE", "TRECE", "CATORCE", "QUINCE", "DIECISÉIS", "DIECISIETE", "DIECIOCHO", "DIECINUEVE", "VEINTE", "VEINTIUNO", "VEINTIDÓS", "VEINTITRÉS", "VEINTICUATRO", "VEINTICINCO", "VEINTISÉIS", "VEINTISIETE", "VEINTIOCHO", "VEINTINUEVE"];
const DECENAS = ["", "", "", "TREINTA", "CUARENTA", "CINCUENTA", "SESENTA", "SETENTA", "OCHENTA", "NOVENTA"];
const CENTENAS = ["", "CIENTO", "DOSCIENTOS", "TRESCIENTOS", "CUATROCIENTOS", "QUINIENTOS", "SEISCIENTOS", "SETECIENTOS", "OCHOCIENTOS", "NOVECIENTOS"];

/** 0–999 en letras ("UNO" al final; se ajusta a "UN" delante de MIL/MILLONES). */
function hastaMil(n: number): string {
  if (n === 0) return "";
  if (n === 100) return "CIEN";
  const c = Math.floor(n / 100);
  const resto = n % 100;
  let texto = CENTENAS[c];
  if (resto) {
    const parte = resto < 30 ? UNIDADES[resto] : DECENAS[Math.floor(resto / 10)] + (resto % 10 ? ` Y ${UNIDADES[resto % 10]}` : "");
    texto = texto ? `${texto} ${parte}` : parte;
  }
  return texto;
}

/** "UNO" final pasa a "UN" (un mil → mil se trata aparte; veintiuno → veintiún). */
const apocopar = (t: string) => t.replace(/VEINTIUNO$/, "VEINTIÚN").replace(/UNO$/, "UN");

/** Entero en letras, hasta 999,999,999,999. */
export function enteroEnLetras(n: number): string {
  if (n === 0) return "CERO";
  const millones = Math.floor(n / 1_000_000);
  const miles = Math.floor((n % 1_000_000) / 1000);
  const resto = n % 1000;
  const partes: string[] = [];
  if (millones) partes.push(millones === 1 ? "UN MILLÓN" : `${apocopar(enteroEnLetras(millones))} MILLONES`);
  if (miles) partes.push(miles === 1 ? "MIL" : `${apocopar(hastaMil(miles))} MIL`);
  if (resto) partes.push(hastaMil(resto));
  return partes.join(" ");
}

/** "TRECE MIL OCHOCIENTOS VEINTICINCO QUETZALES CON 00/100" */
export function quetzalesEnLetras(monto: number): string {
  const centavos = Math.round(monto * 100);
  const entero = Math.floor(centavos / 100);
  const resto = String(centavos % 100).padStart(2, "0");
  const letras = apocopar(enteroEnLetras(entero));
  // "UN MILLÓN DE QUETZALES", "DOS MILLONES DE QUETZALES".
  const de = /MILL(ÓN|ONES)$/.test(letras) ? " DE" : "";
  return `${letras}${de} ${entero === 1 ? "QUETZAL" : "QUETZALES"} CON ${resto}/100`;
}
