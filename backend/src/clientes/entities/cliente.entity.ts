import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** NIT de consumidor final: varios clientes pueden tenerlo. */
export const CONSUMIDOR_FINAL = 'C/F';

@Entity('clientes')
// Un NIT pertenece a un solo cliente, salvo C/F (consumidor final).
@Index('UQ_clientes_nit', ['nit'], { unique: true, where: `nit <> '${CONSUMIDOR_FINAL}'` })
export class Cliente {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 120 })
  nombre: string;

  /** NIT sin guiones ni espacios (p. ej. 1234567K o un CUI de 13 dígitos) o C/F. */
  @Column({ type: 'varchar', length: 15 })
  nit: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  telefono: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  direccion: string | null;

  @Column({ default: true })
  activo: boolean;

  @CreateDateColumn({ name: 'creado_en', type: 'timestamptz' })
  creadoEn: Date;

  @UpdateDateColumn({ name: 'actualizado_en', type: 'timestamptz' })
  actualizadoEn: Date;
}
