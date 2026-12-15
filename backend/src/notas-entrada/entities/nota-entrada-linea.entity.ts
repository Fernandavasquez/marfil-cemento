import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, type Relation } from 'typeorm';
import { decimalTransformer } from '../../common/decimal.transformer.js';
import { Producto } from '../../productos/entities/producto.entity.js';
import { NotaEntrada } from './nota-entrada.entity.js';

/** Una materia prima dentro de un pedido, con su cantidad y precio. */
@Entity('notas_entrada_lineas')
export class NotaEntradaLinea {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => NotaEntrada, (n) => n.lineas, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'nota_id' })
  nota: Relation<NotaEntrada>;

  /** Posición dentro del pedido (1, 2, 3…), para mostrarlas en el orden registrado. */
  @Column({ type: 'smallint' })
  orden: number;

  @ManyToOne(() => Producto, { nullable: false, eager: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'producto_id' })
  producto: Producto;

  @Column({ type: 'int' })
  cantidad: number;

  @Column({
    name: 'precio_unitario',
    type: 'numeric',
    precision: 12,
    scale: 4,
    transformer: decimalTransformer,
  })
  precioUnitario: number;

  /** cantidad × precio unitario, redondeado a centavos. Lo calcula el backend. */
  @Column({ type: 'numeric', precision: 14, scale: 2, transformer: decimalTransformer })
  subtotal: number;
}
