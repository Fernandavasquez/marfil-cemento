import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import type { ControlMensual } from '../../control-mensual/control-mensual.service.js';
import { Usuario } from '../../usuarios/entities/usuario.entity.js';

/** Mes cerrado: ya no acepta salidas, facturas, cobros ni ajustes con fecha en él. */
@Entity('cierres_mes')
export class CierreMes {
  /** AAAA-MM */
  @PrimaryColumn({ type: 'varchar', length: 7 })
  mes: string;

  @CreateDateColumn({ name: 'cerrado_en', type: 'timestamptz' })
  cerradoEn: Date;

  @ManyToOne(() => Usuario, { nullable: false, eager: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'cerrado_por_id' })
  cerradoPor: Usuario;

  @Column({ type: 'varchar', length: 200, nullable: true })
  nota: string | null;

  /** El control mensual tal como quedó al cerrar: es lo que se muestra desde entonces. */
  @Column({ type: 'jsonb', nullable: true, select: false })
  control: ControlMensual | null;
}
