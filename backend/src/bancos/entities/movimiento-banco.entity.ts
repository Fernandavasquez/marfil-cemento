import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { decimalTransformer } from '../../common/decimal.transformer.js';
import { Usuario } from '../../usuarios/entities/usuario.entity.js';
import { Banco } from './banco.entity.js';

export enum TipoMovimientoBanco {
  /** Lo que el banco dice que hay en ese momento: el saldo queda exactamente en ese monto. */
  SALDO = 'saldo',
  DEPOSITO = 'deposito',
  RETIRO = 'retiro',
}

/**
 * Lo que se anota a mano en una cuenta. Los pedidos pagados y los cobros que entran al
 * banco no se copian aquí: el historial los lee de sus tablas, así nunca se desfasan.
 */
@Entity('movimientos_banco')
@Index('IDX_movimientos_banco_banco', ['banco'])
export class MovimientoBanco {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Banco, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'banco_id' })
  banco: Banco;

  /** AAAA-MM-DD */
  @Column({ type: 'date' })
  fecha: string;

  /** Valores de TipoMovimientoBanco. */
  @Column({ type: 'varchar', length: 20 })
  tipo: TipoMovimientoBanco;

  /** Siempre positivo en depósitos y retiros; en un saldo puede ser cero o negativo (sobregiro). */
  @Column({ type: 'numeric', precision: 14, scale: 2, transformer: decimalTransformer })
  monto: number;

  @Column({ type: 'varchar', length: 200, nullable: true })
  concepto: string | null;

  /** Número de la boleta, cheque o transferencia. */
  @Column({ type: 'varchar', length: 60, nullable: true })
  documento: string | null;

  @Column({ name: 'motivo_anulacion', type: 'varchar', length: 200, nullable: true })
  motivoAnulacion: string | null;

  /** Si tiene valor está anulado: se conserva, pero no cuenta. */
  @Column({ name: 'anulado_en', type: 'timestamptz', nullable: true })
  anuladoEn: Date | null;

  @ManyToOne(() => Usuario, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'anulado_por_id' })
  anuladoPor: Usuario | null;

  @ManyToOne(() => Usuario, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'registrado_por_id' })
  registradoPor: Usuario;

  @CreateDateColumn({ name: 'creado_en', type: 'timestamptz' })
  creadoEn: Date;
}
