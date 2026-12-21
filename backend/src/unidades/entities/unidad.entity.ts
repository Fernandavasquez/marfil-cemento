import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

/** Unidad de medida de la materia prima (saco, unidad, metro cúbico…). */
@Entity('unidades')
export class Unidad {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** En singular, como se ve en la materia prima: "Saco". */
  @Column({ type: 'varchar', length: 40, unique: true })
  nombre: string;

  /** Para cantidades distintas de 1: "Sacos". */
  @Column({ type: 'varchar', length: 40 })
  plural: string;

  @Column({ type: 'boolean', default: true })
  activo: boolean;

  /** Cuánta materia prima la usa (solo al listar). */
  totalProductos?: number;

  @CreateDateColumn({ name: 'creado_en', type: 'timestamptz' })
  creadoEn: Date;

  @UpdateDateColumn({ name: 'actualizado_en', type: 'timestamptz' })
  actualizadoEn: Date;
}
