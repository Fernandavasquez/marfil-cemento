import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, type Relation } from 'typeorm';
import { decimalTransformer } from '../../common/decimal.transformer.js';
import { Producto } from '../../productos/entities/producto.entity.js';
import { Salida } from './salida.entity.js';

/** Una materia prima dentro de una salida, con la cantidad despachada. */
@Entity('salidas_lineas')
export class SalidaLinea {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Salida, (s) => s.lineas, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'salida_id' })
  salida: Relation<Salida>;

  /** Posición dentro de la salida (1, 2, 3…). */
  @Column({ type: 'smallint' })
  orden: number;

  @ManyToOne(() => Producto, { nullable: false, eager: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'producto_id' })
  producto: Producto;

  @Column({ type: 'int' })
  cantidad: number;

  /** Precio de venta al que se entregó. Vacío en salidas anteriores a este control. */
  @Column({ name: 'precio_unitario', type: 'numeric', precision: 12, scale: 4, nullable: true, transformer: decimalTransformer })
  precioUnitario: number | null;

  /** cantidad × precio, redondeado a centavos. Lo calcula el backend. */
  @Column({ type: 'numeric', precision: 14, scale: 2, nullable: true, transformer: decimalTransformer })
  subtotal: number | null;

  /** Unidades ya facturadas en facturas vigentes (no es columna: la agrega el servicio). */
  facturado?: number;
}
