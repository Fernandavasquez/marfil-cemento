import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { SalidaLinea } from '../../salidas/entities/salida-linea.entity.js';
import { Factura } from './factura.entity.js';

/** Cuántas unidades de una línea de salida cobra una factura: así una salida se factura por partes. */
@Entity('facturas_salidas_lineas')
@Index('IDX_facturas_salidas_lineas_linea', ['salidaLineaId'])
export class FacturaSalidaLinea {
  @PrimaryColumn({ name: 'factura_id', type: 'uuid' })
  facturaId: string;

  @PrimaryColumn({ name: 'salida_linea_id', type: 'uuid' })
  salidaLineaId: string;

  @ManyToOne(() => Factura, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'factura_id' })
  factura: Factura;

  @ManyToOne(() => SalidaLinea, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'salida_linea_id' })
  salidaLinea: SalidaLinea;

  @Column({ type: 'int' })
  cantidad: number;
}
