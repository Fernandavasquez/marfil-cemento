import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { FiltroBitacoraDto } from './dto/filtro-bitacora.dto.js';
import { RegistroBitacora } from './entities/registro-bitacora.entity.js';

/** Hasta cuántos registros devuelve una consulta. */
export const LIMITE_BITACORA = 1000;

@Injectable()
export class BitacoraService {
  constructor(
    @InjectRepository(RegistroBitacora)
    private readonly repo: Repository<RegistroBitacora>,
  ) {}

  /** Lo más reciente primero. Las fechas se toman en hora de Guatemala. */
  findAll(filtro: FiltroBitacoraDto = {}): Promise<RegistroBitacora[]> {
    const q = this.repo.createQueryBuilder('b').orderBy('b.fecha', 'DESC').take(LIMITE_BITACORA);
    if (filtro.desde) q.andWhere(`b.fecha >= (:desde::date)::timestamp AT TIME ZONE 'America/Guatemala'`, { desde: filtro.desde });
    if (filtro.hasta) q.andWhere(`b.fecha < ((:hasta::date) + 1)::timestamp AT TIME ZONE 'America/Guatemala'`, { hasta: filtro.hasta });
    if (filtro.usuarioId) q.andWhere('b.usuario_id = :usuario', { usuario: filtro.usuarioId });
    if (filtro.modulo) q.andWhere('b.modulo = :modulo', { modulo: filtro.modulo });
    if (filtro.buscar?.trim()) {
      q.andWhere(`(b.accion ILIKE :t OR b.referencia ILIKE :t OR b.detalle ILIKE :t OR b.usuario_nombre ILIKE :t)`, {
        t: `%${filtro.buscar.trim().replace(/[%_\\]/g, '\\$&')}%`,
      });
    }
    return q.getMany();
  }
}
