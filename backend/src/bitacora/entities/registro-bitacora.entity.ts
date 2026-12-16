import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/** Un cambio hecho en el sistema: quién, cuándo, qué y sobre cuál documento. */
@Entity('bitacora')
@Index('IDX_bitacora_fecha', ['fecha'])
export class RegistroBitacora {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @CreateDateColumn({ type: 'timestamptz' })
  fecha: Date;

  /** Sin llave foránea: el registro se conserva aunque se borre el usuario. */
  @Column({ name: 'usuario_id', type: 'uuid', nullable: true })
  usuarioId: string | null;

  @Column({ name: 'usuario_nombre', type: 'varchar', length: 120 })
  usuarioNombre: string;

  @Column({ type: 'varchar', length: 20 })
  rol: string;

  /** Pantalla o módulo: "Facturas a clientes", "Pedidos"… */
  @Column({ type: 'varchar', length: 40 })
  modulo: string;

  /** Lo que hizo, en palabras: "Anuló la factura". */
  @Column({ type: 'varchar', length: 120 })
  accion: string;

  /** El documento: "A-12 · Ferretería La Esquina". */
  @Column({ type: 'varchar', length: 200, default: '' })
  referencia: string;

  /** Motivo u otros datos útiles. */
  @Column({ type: 'varchar', length: 300, default: '' })
  detalle: string;

  @Column({ name: 'entidad_id', type: 'uuid', nullable: true })
  entidadId: string | null;

  @Column({ type: 'varchar', length: 8 })
  metodo: string;

  @Column({ type: 'varchar', length: 200 })
  ruta: string;
}
