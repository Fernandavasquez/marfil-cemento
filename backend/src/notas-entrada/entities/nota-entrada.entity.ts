import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { decimalTransformer } from '../../common/decimal.transformer.js';
import { Producto } from '../../productos/entities/producto.entity.js';
import { Usuario } from '../../usuarios/entities/usuario.entity.js';

export enum EstadoNotaEntrada {
  /** Registrado; el piloto aún no lo recoge. */
  PENDIENTE = 'pendiente',
  /** El piloto ya lo recogió. */
  LIBERADO = 'liberado',
}

export enum FormaPago {
  ABASTO = 'abasto',
  NOTA_CREDITO = 'nota_credito',
}

/**
 * Pedido hecho al proveedor (Cementos Progreso). Solo se guarda el registro:
 * no modifica el inventario.
 */
@Entity('notas_entrada')
export class NotaEntrada {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'numero_pedido', type: 'varchar', length: 30, unique: true })
  numeroPedido: string;

  @Column({ type: 'varchar', length: 120, default: 'Cementos Progreso' })
  proveedor: string;

  @ManyToOne(() => Producto, { nullable: false, eager: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'producto_id' })
  producto: Producto;

  @Column({ name: 'lugar_entrega', type: 'varchar', length: 150 })
  lugarEntrega: string;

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

  /** Valores de FormaPago. Columna de texto para no romper registros existentes. */
  @Column({ name: 'forma_pago', type: 'varchar', length: 40 })
  formaPago: FormaPago;

  @Column({ type: 'varchar', length: 40 })
  banco: string;

  /** Cuenta del pago, p. ej. "ABASTO CEMPRO 000-007927-7". */
  @Column({ type: 'varchar', length: 80, nullable: true })
  cuenta: string | null;

  @Column({ type: 'varchar', length: 60 })
  autorizacion: string;

  @Column({
    type: 'enum',
    enum: EstadoNotaEntrada,
    default: EstadoNotaEntrada.PENDIENTE,
  })
  estado: EstadoNotaEntrada;

  @ManyToOne(() => Usuario, { nullable: true, eager: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'registrado_por_id' })
  registradoPor: Usuario | null;

  @Column({ name: 'liberado_en', type: 'timestamptz', nullable: true })
  liberadoEn: Date | null;

  @ManyToOne(() => Usuario, { nullable: true, eager: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'liberado_por_id' })
  liberadoPor: Usuario | null;

  @CreateDateColumn({ name: 'creado_en', type: 'timestamptz' })
  creadoEn: Date;

  @UpdateDateColumn({ name: 'actualizado_en', type: 'timestamptz' })
  actualizadoEn: Date;
}
