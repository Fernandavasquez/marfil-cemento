import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { NotaEntrada } from '../../notas-entrada/entities/nota-entrada.entity.js';
import { Producto } from '../../productos/entities/producto.entity.js';
import { Salida } from '../../salidas/entities/salida.entity.js';
import { Usuario } from '../../usuarios/entities/usuario.entity.js';

export enum TipoMovimiento {
  /** Conteo físico: inventario inicial o corrección de existencia. */
  AJUSTE = 'ajuste',
  /** Entrada por un pedido de Cementos Progreso liberado. */
  COMPRA = 'compra',
  /** Salida de bodega a un cliente. */
  SALIDA = 'salida',
}

/** Cada cambio de existencia de una materia prima (kárdex). */
@Entity('movimientos_inventario')
@Index(['producto', 'fecha'])
export class MovimientoInventario {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Día del movimiento, AAAA-MM-DD (hora de Guatemala). */
  @Column({ type: 'date' })
  fecha: string;

  @ManyToOne(() => Producto, { nullable: false, eager: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'producto_id' })
  producto: Producto;

  @Column({ type: 'enum', enum: TipoMovimiento })
  tipo: TipoMovimiento;

  /** Positiva si entra, negativa si sale. */
  @Column({ type: 'int' })
  cantidad: number;

  /** Existencia de la materia prima justo después de este movimiento. */
  @Column({ name: 'stock_resultante', type: 'int' })
  stockResultante: number;

  @ManyToOne(() => NotaEntrada, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'nota_id' })
  nota: Relation<NotaEntrada> | null;

  /** Al anular una salida se borran sus movimientos. */
  @ManyToOne(() => Salida, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'salida_id' })
  salida: Relation<Salida> | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  motivo: string | null;

  @ManyToOne(() => Usuario, { nullable: true, eager: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'usuario_id' })
  usuario: Usuario | null;

  @CreateDateColumn({ name: 'creado_en', type: 'timestamptz' })
  creadoEn: Date;
}
