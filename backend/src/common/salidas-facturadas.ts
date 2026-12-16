import type { EntityManager } from 'typeorm';

/** "S-000010", igual que en la pantalla. */
export const textoSalida = (numero: number) => `S-${String(numero).padStart(6, '0')}`;

export interface FacturaDeSalida {
  id: string;
  serie: string;
  numero: string;
}

/** La factura vigente de cada salida (las que no tienen, no aparecen en el mapa). */
export async function facturasDeSalidas(manager: Pick<EntityManager, 'query'>, salidaIds: string[]): Promise<Map<string, FacturaDeSalida>> {
  if (!salidaIds.length) return new Map();
  const filas = (await manager.query(
    `SELECT fs.salida_id, f.id, f.serie, f.numero FROM facturas_salidas fs JOIN facturas f ON f.id = fs.factura_id
     WHERE f.estado = 'vigente' AND fs.salida_id = ANY($1::uuid[])`,
    [salidaIds],
  )) as { salida_id: string; id: string; serie: string; numero: string }[];
  return new Map(filas.map((f) => [f.salida_id, { id: f.id, serie: f.serie, numero: f.numero }]));
}
