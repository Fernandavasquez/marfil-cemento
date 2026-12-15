import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, type Relation } from 'typeorm';
import { decimalTransformer } from '../../common/decimal.transformer.js';
import { Producto } from '../../productos/entities/producto.entity.js';
import { Factura } from './factura.entity.js';

/** Una materia prima facturada, con cantidad, precio y subtotal. */
@Entity('facturas_lineas')
export class FacturaLinea {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Factura, (f) => f.lineas, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'factura_id' })
  factura: Relation<Factura>;

  @Column({ type: 'smallint' })
  orden: number;

  @ManyToOne(() => Producto, { nullable: false, eager: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'producto_id' })
  producto: Producto;

  @Column({ type: 'int' })
  cantidad: number;

  @Column({ name: 'precio_unitario', type: 'numeric', precision: 12, scale: 4, transformer: decimalTransformer })
  precioUnitario: number;

  /** cantidad × precio, redondeado a centavos. Lo calcula el backend. */
  @Column({ type: 'numeric', precision: 14, scale: 2, transformer: decimalTransformer })
  subtotal: number;
}
