import { Column, Entity, JoinColumn, ManyToOne, OneToOne, PrimaryColumn, UpdateDateColumn } from 'typeorm';
import { Producto } from '../../productos/entities/producto.entity.js';
import { Usuario } from '../../usuarios/entities/usuario.entity.js';

/**
 * Lo pendiente de facturar que traía cada materia prima antes de usar el sistema
 * (el "restante del mes anterior" del primer mes). Desde ahí se arrastra solo.
 */
@Entity('pendientes_facturacion_iniciales')
export class PendienteInicial {
  @PrimaryColumn({ name: 'producto_id', type: 'uuid' })
  productoId: string;

  @OneToOne(() => Producto, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'producto_id' })
  producto: Producto;

  /** Mes desde el que cuenta, AAAA-MM: es el "restante del mes anterior" de ese mes. */
  @Column({ type: 'varchar', length: 7 })
  mes: string;

  /** Puede ser negativo: se facturó más de lo que se sacó. */
  @Column({ type: 'int' })
  cantidad: number;

  @ManyToOne(() => Usuario, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'usuario_id' })
  usuario: Usuario | null;

  @UpdateDateColumn({ name: 'actualizado_en', type: 'timestamptz' })
  actualizadoEn: Date;
}
