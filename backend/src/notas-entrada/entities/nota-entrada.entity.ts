import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  type Relation,
} from 'typeorm';
import { Banco } from '../../bancos/entities/banco.entity.js';
import { decimalTransformer } from '../../common/decimal.transformer.js';
import { Usuario } from '../../usuarios/entities/usuario.entity.js';
import { NotaEntradaLinea } from './nota-entrada-linea.entity.js';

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

  /** Materias primas del pedido; siempre al menos una. */
  @OneToMany(() => NotaEntradaLinea, (l) => l.nota, { eager: true, cascade: true })
  lineas: Relation<NotaEntradaLinea>[];

  /** Fecha del pedido, AAAA-MM-DD (puede ser anterior al día en que se registró). */
  @Column({ name: 'fecha_pedido', type: 'date', default: () => 'CURRENT_DATE' })
  fechaPedido: string;

  @Column({ name: 'lugar_entrega', type: 'varchar', length: 150 })
  lugarEntrega: string;

  /** Suma de los subtotales de las líneas. Lo calcula el backend. */
  @Column({
    type: 'numeric',
    precision: 14,
    scale: 2,
    default: 0,
    transformer: decimalTransformer,
  })
  total: number;

  /** Valores de FormaPago. Columna de texto para no romper registros existentes. */
  @Column({ name: 'forma_pago', type: 'varchar', length: 40 })
  formaPago: FormaPago;

  /** Nombre del banco al momento del pedido (se conserva aunque el banco cambie de nombre). */
  @Column({ type: 'varchar', length: 40 })
  banco: string;

  /** Banco elegido al hacer el pedido. En abasto el dinero sale hasta que se paga (pagoBancoId). */
  @Column({ name: 'banco_id', type: 'uuid', nullable: true })
  bancoId: string | null;

  @ManyToOne(() => Banco, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'banco_id' })
  bancoCuenta?: Banco | null;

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

  /** Quién recogió el pedido. Vacío mientras no se libera y en los liberados antes de este control. */
  @Column({ type: 'varchar', length: 120, nullable: true })
  piloto: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  placa: string | null;

  /** A dónde llevó el piloto la materia prima. */
  @Column({ type: 'varchar', length: 150, nullable: true })
  destino: string | null;

  /** Factura de Cementos Progreso. Vacío mientras el pedido no está facturado. */
  @Column({ name: 'factura_numero', type: 'varchar', length: 60, nullable: true })
  facturaNumero: string | null;

  /** Número SAP de la factura. Vacío si no se anotó. */
  @Column({ name: 'factura_sap', type: 'varchar', length: 40, nullable: true })
  facturaSap: string | null;

  @Column({ name: 'factura_fecha', type: 'date', nullable: true })
  facturaFecha: string | null;

  @Column({ name: 'factura_observaciones', type: 'varchar', length: 300, nullable: true })
  facturaObservaciones: string | null;

  /** Cuándo se marcó como facturado; si tiene valor, el pedido está facturado. */
  @Column({ name: 'facturado_en', type: 'timestamptz', nullable: true })
  facturadoEn: Date | null;

  @ManyToOne(() => Usuario, { nullable: true, eager: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'facturado_por_id' })
  facturadoPor: Usuario | null;

  /** Abasto: días para pagar, contados desde la fecha de la factura. */
  @Column({ name: 'dias_gracia', type: 'int', default: 15 })
  diasGracia: number;

  /** Abasto: día en que se pagó la factura, AAAA-MM-DD. */
  @Column({ name: 'pago_fecha', type: 'date', nullable: true })
  pagoFecha: string | null;

  /** Banco del que salió el pago. */
  @Column({ name: 'pago_banco_id', type: 'uuid', nullable: true })
  pagoBancoId: string | null;

  @ManyToOne(() => Banco, { nullable: true, eager: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'pago_banco_id' })
  pagoBanco?: Banco | null;

  /** Interés cobrado por pagar tarde. */
  @Column({ name: 'pago_interes', type: 'numeric', precision: 14, scale: 2, nullable: true, transformer: decimalTransformer })
  pagoInteres: number | null;

  @Column({ name: 'pago_referencia', type: 'varchar', length: 60, nullable: true })
  pagoReferencia: string | null;

  /** Cuándo se registró el pago; si tiene valor, el abasto está pagado. */
  @Column({ name: 'pagado_en', type: 'timestamptz', nullable: true })
  pagadoEn: Date | null;

  @ManyToOne(() => Usuario, { nullable: true, eager: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'pagado_por_id' })
  pagadoPor: Usuario | null;

  @CreateDateColumn({ name: 'creado_en', type: 'timestamptz' })
  creadoEn: Date;

  @UpdateDateColumn({ name: 'actualizado_en', type: 'timestamptz' })
  actualizadoEn: Date;
}
