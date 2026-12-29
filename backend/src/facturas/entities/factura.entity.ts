import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { Cliente } from '../../clientes/entities/cliente.entity.js';
import { decimalTransformer } from '../../common/decimal.transformer.js';
import { Usuario } from '../../usuarios/entities/usuario.entity.js';
import { FacturaLinea } from './factura-linea.entity.js';

export enum EstadoFactura {
  VIGENTE = 'vigente',
  /** Anulada: se conserva, pero ya no cuenta en totales ni en lo facturado. */
  ANULADA = 'anulada',
}

/** Factura que El Marfil emite a un cliente. */
@Entity('facturas')
// Una serie y número solo se usan una vez (aunque la factura se anule).
@Index('UQ_facturas_serie_numero', ['serie', 'numero'], { unique: true })
export class Factura {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Serie de la factura (puede ir vacía). */
  @Column({ type: 'varchar', length: 30, default: '' })
  serie: string;

  @Column({ type: 'varchar', length: 30 })
  numero: string;

  /** Día de la factura, AAAA-MM-DD. */
  @Column({ type: 'date' })
  fecha: string;

  @ManyToOne(() => Cliente, { nullable: false, eager: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'cliente_id' })
  cliente: Cliente;

  /** Nombre que lleva la factura si quien compró pidió que saliera a otro nombre; null: el del cliente. */
  @Column({ name: 'a_nombre_de', type: 'varchar', length: 120, nullable: true })
  aNombreDe: string | null;

  /** NIT que lleva la factura cuando sale a otro nombre. */
  @Column({ name: 'a_nombre_nit', type: 'varchar', length: 20, nullable: true })
  aNombreNit: string | null;

  @OneToMany(() => FacturaLinea, (l) => l.factura, { eager: true, cascade: true })
  lineas: Relation<FacturaLinea>[];

  /** Suma de los subtotales. Lo calcula el backend. */
  @Column({ type: 'numeric', precision: 14, scale: 2, transformer: decimalTransformer })
  total: number;

  @Column({ type: 'varchar', length: 300, nullable: true })
  observaciones: string | null;

  @Column({ type: 'enum', enum: EstadoFactura, default: EstadoFactura.VIGENTE })
  estado: EstadoFactura;

  @Column({ name: 'motivo_anulacion', type: 'varchar', length: 200, nullable: true })
  motivoAnulacion: string | null;

  @Column({ name: 'anulada_en', type: 'timestamptz', nullable: true })
  anuladaEn: Date | null;

  @ManyToOne(() => Usuario, { nullable: true, eager: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'anulada_por_id' })
  anuladaPor: Usuario | null;

  @ManyToOne(() => Usuario, { nullable: false, eager: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'registrado_por_id' })
  registradoPor: Usuario;

  @CreateDateColumn({ name: 'creado_en', type: 'timestamptz' })
  creadoEn: Date;

  /** Suma de los cobros vigentes (no es columna: la agrega el servicio). */
  pagado?: number;

  /** total − pagado (no es columna: la agrega el servicio). */
  saldo?: number;

  /** Salidas de bodega que cobra (no es columna: la agrega el servicio). */
  salidas?: { id: string; numero: number; fecha: string }[];
}
