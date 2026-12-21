import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Categoria } from '../../categorias/entities/categoria.entity.js';
import { decimalTransformer } from '../../common/decimal.transformer.js';
import { Unidad } from '../../unidades/entities/unidad.entity.js';

/** Valores de la columna anterior "unidad" (antes de la tabla de unidades). */
export enum UnidadMedida {
  SACO = 'saco',
  UNIDAD = 'unidad',
  METRO_CUBICO = 'm3',
  KILOGRAMO = 'kg',
  TONELADA = 'tonelada',
}

@Entity('productos')
export class Producto {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50, unique: true })
  codigo: string;

  @Column({ type: 'varchar', length: 150 })
  nombre: string;

  @Column({ type: 'text', nullable: true })
  descripcion: string | null;

  /** Obligatoria al crear; la columna admite null solo por los registros anteriores. */
  @ManyToOne(() => Categoria, (categoria) => categoria.productos, {
    eager: true,
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'categoria_id' })
  categoria: Categoria | null;

  /** Unidad de medida (tabla de unidades). Admite null solo hasta pasar los registros anteriores. */
  @ManyToOne(() => Unidad, { eager: true, nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'unidad_id' })
  unidad: Unidad | null;

  /**
   * Columna anterior, de cuando las unidades eran una lista fija. Ya no se usa: se conserva
   * (sin leerla) para no perder el dato al actualizar; al arrancar se pasa a unidad_id.
   */
  @Column({ name: 'unidad', type: 'enum', enum: UnidadMedida, default: UnidadMedida.UNIDAD, select: false })
  unidadAnterior?: UnidadMedida;

  @Column({
    name: 'precio_compra',
    type: 'numeric',
    precision: 12,
    scale: 2,
    default: 0,
    transformer: decimalTransformer,
  })
  precioCompra: number;

  @Column({
    name: 'precio_venta',
    type: 'numeric',
    precision: 12,
    scale: 2,
    default: 0,
    transformer: decimalTransformer,
  })
  precioVenta: number;

  @Column({ type: 'int', default: 0 })
  stock: number;

  @Column({ name: 'stock_minimo', type: 'int', default: 0 })
  stockMinimo: number;

  @Column({ type: 'boolean', default: true })
  activo: boolean;

  @CreateDateColumn({ name: 'creado_en', type: 'timestamptz' })
  creadoEn: Date;

  @UpdateDateColumn({ name: 'actualizado_en', type: 'timestamptz' })
  actualizadoEn: Date;
}
