import {
  Column,
  CreateDateColumn,
  Entity,
  Generated,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { Cliente } from '../../clientes/entities/cliente.entity.js';
import { Usuario } from '../../usuarios/entities/usuario.entity.js';
import { SalidaLinea } from './salida-linea.entity.js';

export enum EstadoSalida {
  VIGENTE = 'vigente',
  /** Anulada: se conserva con su motivo, pero su materia prima regresó a la existencia. */
  ANULADA = 'anulada',
}

/** Cómo paga el cliente. El dinero recibido se guarda aparte, como cobro. */
export enum FormaPagoSalida {
  EFECTIVO = 'efectivo',
  CHEQUE = 'cheque',
  DEPOSITO = 'deposito',
  TRANSFERENCIA = 'transferencia',
  CREDITO = 'credito',
}

/** Material que sale de bodega hacia un cliente (despacho). Lo registra el bodeguero. */
@Entity('salidas')
export class Salida {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Correlativo (1, 2, 3…); se muestra como S-000001. */
  @Column({ type: 'int', unique: true })
  @Generated('increment')
  numero: number;

  /** Día del despacho, AAAA-MM-DD. */
  @Column({ type: 'date' })
  fecha: string;

  @ManyToOne(() => Cliente, { nullable: false, eager: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'cliente_id' })
  cliente: Cliente;

  @OneToMany(() => SalidaLinea, (l) => l.salida, { eager: true, cascade: true })
  lineas: Relation<SalidaLinea>[];

  @Column({ type: 'varchar', length: 300, nullable: true })
  observaciones: string | null;

  /** false: el cliente no quiso factura; la salida cuenta como venta y se cobra directamente. */
  @Column({ name: 'con_factura', type: 'boolean', default: true })
  conFactura: boolean;

  /** Valores de FormaPagoSalida; null en las salidas registradas antes de pedirla. */
  @Column({ name: 'forma_pago', type: 'varchar', length: 20, nullable: true })
  formaPago: FormaPagoSalida | null;

  @Column({ type: 'enum', enum: EstadoSalida, default: EstadoSalida.VIGENTE })
  estado: EstadoSalida;

  @Column({ name: 'motivo_anulacion', type: 'varchar', length: 200, nullable: true })
  motivoAnulacion: string | null;

  @Column({ name: 'anulada_en', type: 'timestamptz', nullable: true })
  anuladaEn: Date | null;

  @ManyToOne(() => Usuario, { nullable: true, eager: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'anulada_por_id' })
  anuladaPor: Usuario | null;

  /** Suma de los subtotales (no es columna: la agrega el servicio). */
  total?: number;

  /** true si se registró sin precio y el total se calcula con el precio de venta actual. */
  precioEstimado?: boolean;

  /** Pagado al salir el material, o después si es sin factura (no es columna: lo agrega el servicio). */
  pagado?: number;

  /** De lo pagado, lo que todavía no pasa a una factura (no es columna: lo agrega el servicio). */
  anticipo?: number;

  /** Facturas vigentes que la cobran, completa o por partes (no es columna: las agrega el servicio). */
  facturas?: { id: string; serie: string; numero: string }[];

  @ManyToOne(() => Usuario, { nullable: false, eager: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'registrado_por_id' })
  registradoPor: Usuario;

  @CreateDateColumn({ name: 'creado_en', type: 'timestamptz' })
  creadoEn: Date;
}
