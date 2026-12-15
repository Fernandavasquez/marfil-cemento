import { BadRequestException } from '@nestjs/common';

/** Fecha de hoy en Guatemala (UTC-6, sin horario de verano), AAAA-MM-DD. */
export function hoyGuatemala(ahora = new Date()): string {
  return new Date(ahora.getTime() - 6 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** Valida una fecha AAAA-MM-DD: que exista (no 30 de febrero) y que no sea futura. */
export function validarFecha(fecha: string, nombre: string): void {
  const dia = new Date(`${fecha}T00:00:00Z`);
  if (Number.isNaN(dia.getTime()) || dia.toISOString().slice(0, 10) !== fecha) {
    throw new BadRequestException(`La fecha ${nombre} no es válida`);
  }
  if (fecha > hoyGuatemala()) {
    throw new BadRequestException(`La fecha ${nombre} no puede ser futura`);
  }
}
