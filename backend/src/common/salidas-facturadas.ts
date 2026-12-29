import type { EntityManager } from 'typeorm';

/** "S-000010", igual que en la pantalla. */
export const textoSalida = (numero: number) => `S-${String(numero).padStart(6, '0')}`;

export interface FacturaDeSalida {
  id: string;
  serie: string;
  numero: string;
}

/** Las facturas vigentes de cada salida, que puede facturarse por partes (las que no tienen, no aparecen en el mapa). */
export async function facturasDeSalidas(manager: Pick<EntityManager, 'query'>, salidaIds: string[]): Promise<Map<string, FacturaDeSalida[]>> {
  if (!salidaIds.length) return new Map();
  const filas = (await manager.query(
    `SELECT fs.salida_id, f.id, f.serie, f.numero FROM facturas_salidas fs JOIN facturas f ON f.id = fs.factura_id
     WHERE f.estado = 'vigente' AND fs.salida_id = ANY($1::uuid[]) ORDER BY f.fecha, f.creado_en`,
    [salidaIds],
  )) as { salida_id: string; id: string; serie: string; numero: string }[];
  const mapa = new Map<string, FacturaDeSalida[]>();
  for (const f of filas) mapa.set(f.salida_id, [...(mapa.get(f.salida_id) ?? []), { id: f.id, serie: f.serie, numero: f.numero }]);
  return mapa;
}

/** Una línea de salida con lo que ya se facturó de ella. */
export interface LineaFacturada {
  salidaId: string;
  lineaId: string;
  productoId: string;
  cantidad: number;
  facturado: number;
}

/**
 * Lo facturado (en facturas vigentes) de cada línea de las salidas. Un enlace antiguo, sin
 * cantidades guardadas, cobra la salida completa.
 */
export async function lineasFacturadas(manager: Pick<EntityManager, 'query'>, salidaIds: string[]): Promise<LineaFacturada[]> {
  if (!salidaIds.length) return [];
  const filas = (await manager.query(
    `SELECT sl.salida_id, sl.id AS linea_id, sl.producto_id, sl.cantidad,
            COALESCE((
              SELECT SUM(CASE
                WHEN fl.cantidad IS NOT NULL THEN fl.cantidad
                WHEN EXISTS (SELECT 1 FROM facturas_salidas_lineas o JOIN salidas_lineas ol ON ol.id = o.salida_linea_id
                             WHERE o.factura_id = fs.factura_id AND ol.salida_id = sl.salida_id) THEN 0
                ELSE sl.cantidad END)
              FROM facturas_salidas fs JOIN facturas f ON f.id = fs.factura_id AND f.estado = 'vigente'
              LEFT JOIN facturas_salidas_lineas fl ON fl.factura_id = fs.factura_id AND fl.salida_linea_id = sl.id
              WHERE fs.salida_id = sl.salida_id
            ), 0) AS facturado
     FROM salidas_lineas sl WHERE sl.salida_id = ANY($1::uuid[]) ORDER BY sl.orden`,
    [salidaIds],
  )) as { salida_id: string; linea_id: string; producto_id: string; cantidad: number; facturado: string }[];
  return filas.map((f) => ({
    salidaId: f.salida_id,
    lineaId: f.linea_id,
    productoId: f.producto_id,
    cantidad: Number(f.cantidad),
    facturado: Number(f.facturado),
  }));
}
