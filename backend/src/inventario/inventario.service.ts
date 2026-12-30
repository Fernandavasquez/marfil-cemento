import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, EntityManager, LessThanOrEqual, MoreThanOrEqual, Repository, type FindOptionsWhere } from 'typeorm';
import { hoyGuatemala, validarFecha } from '../common/fechas.js';
import { exigirMesAbierto } from '../common/cierres.js';
import { Producto } from '../productos/entities/producto.entity.js';
import type { Usuario } from '../usuarios/entities/usuario.entity.js';
import { AjustarExistenciaDto } from './dto/ajustar-existencia.dto.js';
import { FiltroMovimientosDto } from './dto/filtro-movimientos.dto.js';
import { MovimientoInventario, TipoMovimiento } from './entities/movimiento-inventario.entity.js';

export interface DatosMovimiento {
  productoId: string;
  /** Positiva si entra, negativa si sale. */
  cantidad: number;
  tipo: TipoMovimiento;
  fecha: string;
  usuario: Usuario | null;
  notaId?: string;
  salidaId?: string;
  motivo?: string | null;
}

const unidades = (n: number) => n.toLocaleString('es-GT');

@Injectable()
export class InventarioService {
  constructor(
    @InjectRepository(MovimientoInventario)
    private readonly movimientosRepo: Repository<MovimientoInventario>,
  ) {}

  /**
   * Cambia la existencia de una materia prima y anota el movimiento, dentro de la
   * transacción de quien llama. La suma es condicional en la base de datos: dos
   * salidas a la vez no pueden dejar la existencia en negativo.
   */
  async mover(manager: EntityManager, datos: DatosMovimiento): Promise<MovimientoInventario> {
    const resultado = await manager
      .createQueryBuilder()
      .update(Producto)
      .set({ stock: () => 'stock + :cantidad' })
      .where('id = :id AND stock + :cantidad >= 0', { id: datos.productoId, cantidad: datos.cantidad })
      .returning(['stock'])
      .execute();
    if (!resultado.affected) {
      const producto = await manager.findOneBy(Producto, { id: datos.productoId });
      if (!producto) throw new NotFoundException(`Materia prima ${datos.productoId} no encontrada`);
      throw new BadRequestException(
        `No hay suficiente ${producto.nombre}: hay ${unidades(producto.stock)} y se quieren sacar ${unidades(-datos.cantidad)}. Si en bodega sí hay, corrige la existencia en Materia prima.`,
      );
    }
    if (datos.cantidad < 0) await this.exigirExistenciaEnFecha(manager, datos);
    const stockResultante = Number((resultado.raw as { stock: number }[])[0].stock);
    return manager.save(
      manager.create(MovimientoInventario, {
        fecha: datos.fecha,
        producto: { id: datos.productoId },
        tipo: datos.tipo,
        cantidad: datos.cantidad,
        stockResultante,
        nota: datos.notaId ? { id: datos.notaId } : null,
        salida: datos.salidaId ? { id: datos.salidaId } : null,
        motivo: datos.motivo ?? null,
        usuario: datos.usuario ? { id: datos.usuario.id } : null,
      }),
    );
  }

  /**
   * Con una fecha pasada no basta con que hoy alcance: ese día, y todos los siguientes hasta
   * hoy, la existencia no puede quedar en negativo. La materia prima ya está bloqueada por
   * el UPDATE de quien llama.
   */
  private async exigirExistenciaEnFecha(manager: EntityManager, datos: DatosMovimiento): Promise<void> {
    const [menor] = (await manager.query(
      `WITH d AS (
         SELECT fecha, SUM(SUM(cantidad)) OVER (ORDER BY fecha) AS saldo
         FROM movimientos_inventario WHERE producto_id = $1 GROUP BY fecha
       )
       SELECT to_char(fecha, 'DD/MM/YYYY') AS dia, saldo FROM (
         SELECT $2::date AS fecha, COALESCE((SELECT saldo FROM d WHERE fecha <= $2::date ORDER BY fecha DESC LIMIT 1), 0) AS saldo
         UNION ALL SELECT fecha, saldo FROM d WHERE fecha > $2::date
       ) x ORDER BY saldo, x.fecha LIMIT 1`,
      [datos.productoId, datos.fecha],
    )) as { dia: string; saldo: string }[];
    if (!menor || Number(menor.saldo) + datos.cantidad >= 0) return;
    const producto = await manager.findOneBy(Producto, { id: datos.productoId });
    throw new BadRequestException(
      `No se puede con esa fecha: el ${menor.dia} solo había ${unidades(Number(menor.saldo))} de ${producto?.nombre ?? 'la materia prima'} y se quieren restar ${unidades(-datos.cantidad)}. Revisa la fecha o anota un conteo físico de ese día.`,
    );
  }

  /**
   * Cuánto había en una fecha: al terminar ese día o, si es el día 1, al empezarlo (el conteo
   * del día 1 es el inventario inicial del mes). Se obtiene quitando a la existencia de hoy
   * lo que se movió después.
   */
  private async existenciaEn(manager: Pick<EntityManager, 'query'>, producto: Pick<Producto, 'id' | 'stock'>, fecha: string): Promise<number> {
    const despues = fecha.endsWith('-01') ? `(fecha > $2 OR (fecha = $2 AND tipo <> 'ajuste'))` : 'fecha > $2';
    const [r] = (await manager.query(
      `SELECT COALESCE(SUM(cantidad), 0) AS movido FROM movimientos_inventario WHERE producto_id = $1 AND ${despues}`,
      [producto.id, fecha],
    )) as { movido: string }[];
    return producto.stock - Number(r?.movido ?? 0);
  }

  /** Para el formulario del conteo: cuánto había en esa fecha y cuánto hay hoy. */
  async existenciaEnFecha(productoId: string, fecha: string): Promise<{ existencia: number; hoy: number }> {
    validarFecha(fecha, 'del conteo');
    const { manager } = this.movimientosRepo;
    const producto = await manager.findOneBy(Producto, { id: productoId });
    if (!producto) throw new NotFoundException(`Materia prima ${productoId} no encontrada`);
    return { existencia: await this.existenciaEn(manager, producto, fecha), hoy: producto.stock };
  }

  /**
   * Registra un conteo físico: la existencia de esa fecha pasa a ser la contada y se anota la
   * diferencia como ajuste (lo que se movió después sigue contando). Sirve para el inventario
   * inicial y para corregir.
   */
  async ajustar(dto: AjustarExistenciaDto, usuario: Usuario): Promise<MovimientoInventario> {
    const fecha = dto.fecha ?? hoyGuatemala();
    validarFecha(fecha, 'del conteo');
    return this.movimientosRepo.manager.transaction(async (manager) => {
      await exigirMesAbierto(manager, fecha, 'ajustar la existencia con fecha en él');
      const producto = await manager.findOne(Producto, {
        where: { id: dto.productoId },
        lock: { mode: 'pessimistic_write' },
        loadEagerRelations: false,
      });
      if (!producto) throw new NotFoundException(`Materia prima ${dto.productoId} no encontrada`);
      const habia = await this.existenciaEn(manager, producto, fecha);
      const diferencia = dto.existencia - habia;
      if (diferencia === 0) {
        throw new BadRequestException(
          `${producto.nombre} ya tiene ${unidades(habia)} en el sistema en esa fecha: no hay nada que ajustar`,
        );
      }
      return this.mover(manager, {
        productoId: producto.id,
        cantidad: diferencia,
        tipo: TipoMovimiento.AJUSTE,
        fecha,
        usuario,
        motivo: dto.motivo?.trim() || null,
      });
    });
  }

  /** Movimientos más recientes primero (máximo 500). */
  findAll(filtro: FiltroMovimientosDto = {}): Promise<MovimientoInventario[]> {
    const where: FindOptionsWhere<MovimientoInventario> = {};
    if (filtro.productoId) where.producto = { id: filtro.productoId };
    if (filtro.tipo) where.tipo = filtro.tipo;
    if (filtro.notaId) where.nota = { id: filtro.notaId };
    if (filtro.salidaId) where.salida = { id: filtro.salidaId };
    if (filtro.desde && filtro.hasta) where.fecha = Between(filtro.desde, filtro.hasta);
    else if (filtro.desde) where.fecha = MoreThanOrEqual(filtro.desde);
    else if (filtro.hasta) where.fecha = LessThanOrEqual(filtro.hasta);
    return this.movimientosRepo.find({
      where,
      relations: { nota: true, salida: { cliente: true } },
      order: { fecha: 'DESC', creadoEn: 'DESC' },
      take: 500,
    });
  }
}
