import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Banco } from '../../bancos/entities/banco.entity.js';
import { decimalTransformer } from '../../common/decimal.transformer.js';
import { Factura } from '../../facturas/entities/factura.entity.js';
import { Salida } from '../../salidas/entities/salida.entity.js';
import { Usuario } from '../../usuarios/entities/usuario.entity.js';

export enum FormaCobro {
  EFECTIVO = 'efectivo',
  DEPOSITO = 'deposito',
  TRANSFERENCIA = 'transferencia',
  CHEQUE = 'cheque',
}

export enum EstadoCobro {
  VIGENTE = 'vigente',
  /** Anulado: se conserva, pero ya no rebaja el saldo. */
  ANULADO = 'anulado',
}

/** Pago o abono de un cliente a una de sus facturas, o a una salida que pidió sin factura (una de las dos). */
@Entity('cobros')
@Index('IDX_cobros_factura', ['factura'])
@Index('IDX_cobros_salida', ['salida'])
@Check('CK_cobros_documento', '(factura_id IS NULL) <> (salida_id IS NULL)')
export class Cobro {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Factura, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'factura_id' })
  factura: Factura | null;

  /** La salida sin factura que paga. */
  @ManyToOne(() => Salida, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'salida_id' })
  salida: Salida | null;

  /** Día en que se recibió el pago, AAAA-MM-DD. */
  @Column({ type: 'date' })
  fecha: string;

  @Column({ type: 'numeric', precision: 14, scale: 2, transformer: decimalTransformer })
  monto: number;

  /** Valores de FormaCobro. */
  @Column({ type: 'varchar', length: 20 })
  forma: FormaCobro;

  /** Banco donde entró el depósito o la transferencia. */
  @ManyToOne(() => Banco, { nullable: true, eager: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'banco_id' })
  banco: Banco | null;

  /** Número de boleta, de cheque o de transferencia. */
  @Column({ type: 'varchar', length: 60, nullable: true })
  referencia: string | null;

  @Column({ type: 'varchar', length: 300, nullable: true })
  observaciones: string | null;

  @Column({ type: 'enum', enum: EstadoCobro, default: EstadoCobro.VIGENTE })
  estado: EstadoCobro;

  @Column({ name: 'motivo_anulacion', type: 'varchar', length: 200, nullable: true })
  motivoAnulacion: string | null;

  @Column({ name: 'anulado_en', type: 'timestamptz', nullable: true })
  anuladoEn: Date | null;

  @ManyToOne(() => Usuario, { nullable: true, eager: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'anulado_por_id' })
  anuladoPor: Usuario | null;

  @ManyToOne(() => Usuario, { nullable: false, eager: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'registrado_por_id' })
  registradoPor: Usuario;

  @CreateDateColumn({ name: 'creado_en', type: 'timestamptz' })
  creadoEn: Date;
}
