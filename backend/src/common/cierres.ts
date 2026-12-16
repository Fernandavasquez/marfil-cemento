import { ConflictException } from '@nestjs/common';
import type { EntityManager } from 'typeorm';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** "2026-11" → "noviembre 2026". */
export const nombreMes = (mes: string) => `${MESES[Number(mes.slice(5, 7)) - 1] ?? mes} ${mes.slice(0, 4)}`;

/**
 * Un mes cerrado ya no acepta cambios con fecha en él: así los números que se
 * entregaron no se mueven. Se llama dentro de la operación, con su manager.
 */
export async function exigirMesAbierto(manager: Pick<EntityManager, 'query'>, fecha: string, que: string): Promise<void> {
  const mes = fecha.slice(0, 7);
  const filas = (await manager.query(`SELECT 1 FROM cierres_mes WHERE mes = $1`, [mes])) as unknown[] | undefined;
  if (filas?.length) {
    throw new ConflictException(
      `El mes de ${nombreMes(mes)} está cerrado: no se puede ${que}. El administrador puede reabrirlo en Cierre de mes.`,
    );
  }
}
