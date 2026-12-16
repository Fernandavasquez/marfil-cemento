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

  /** Devuelve existencia sin anotar movimiento (al anular una salida, cuyos movimientos se borran con ella). */
  async devolver(manager: EntityManager, productoId: string, cantidad: number): Promise<void> {
    await manager
      .createQueryBuilder()
      .update(Producto)
      .set({ stock: () => 'stock + :cantidad' })
      .where('id = :id', { id: productoId, cantidad })
      .execute();
  }

  /**
   * Registra un conteo físico: la existencia pasa a ser la contada y se anota la
   * diferencia como ajuste. Sirve para el inventario inicial y para corregir.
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
      const diferencia = dto.existencia - producto.stock;
      if (diferencia === 0) {
        throw new BadRequestException(
          `${producto.nombre} ya tiene ${unidades(producto.stock)} en el sistema: no hay nada que ajustar`,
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
