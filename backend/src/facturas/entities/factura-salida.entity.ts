import { Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { Salida } from '../../salidas/entities/salida.entity.js';
import { Factura } from './factura.entity.js';

/**
 * Qué salidas de bodega cobra cada factura. Una salida se puede facturar por partes, en varias
 * facturas (las cantidades van en FacturaSalidaLinea); si una factura se anula, el enlace queda
 * como historia y lo que cobraba vuelve a estar "por facturar".
 */
@Entity('facturas_salidas')
@Index('IDX_facturas_salidas_salida', ['salidaId'])
export class FacturaSalida {
  @PrimaryColumn('uuid', { name: 'factura_id' })
  facturaId: string;

  @PrimaryColumn('uuid', { name: 'salida_id' })
  salidaId: string;

  @ManyToOne(() => Factura, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'factura_id' })
  factura?: Factura;

  // Si se anula (borra) una salida ligada solo a facturas anuladas, el enlace se va con ella.
  @ManyToOne(() => Salida, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'salida_id' })
  salida?: Salida;
}
