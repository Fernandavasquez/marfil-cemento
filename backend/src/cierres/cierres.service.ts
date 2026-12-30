import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import { nombreMes } from '../common/cierres.js';
import { hoyGuatemala } from '../common/fechas.js';
import { ControlMensualService } from '../control-mensual/control-mensual.service.js';
import type { Usuario } from '../usuarios/entities/usuario.entity.js';
import { CierreMes } from './entities/cierre-mes.entity.js';

const PG_UNIQUE_VIOLATION = '23505';

/** Meses AAAA-MM hacia atrás desde `desde` (incluido). */
export function mesesAtras(desde: string, cuantos: number): string[] {
  const [a, m] = desde.split('-').map(Number) as [number, number];
  return Array.from({ length: cuantos }, (_, i) => {
    const d = new Date(Date.UTC(a, m - 1 - i, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  });
}

export interface EstadoMes {
  mes: string;
  /** El mes ya terminó (solo esos se pueden cerrar). */
  terminado: boolean;
  cierre: CierreMes | null;
  salidas: number;
  facturas: number;
  cobros: number;
  ajustes: number;
}

@Injectable()
export class CierresService {
  constructor(
    @InjectRepository(CierreMes)
    private readonly repo: Repository<CierreMes>,
    private readonly control: ControlMensualService,
  ) {}

  /** Los últimos 12 meses (el actual primero), con su cierre y cuánto se movió en cada uno. */
  async estado(): Promise<EstadoMes[]> {
    const actual = hoyGuatemala().slice(0, 7);
    const meses = mesesAtras(actual, 12);
    const [cierres, conteos] = await Promise.all([
      this.repo.find(),
      this.repo.manager.query(
        `SELECT mes, SUM(salidas)::int AS salidas, SUM(facturas)::int AS facturas, SUM(cobros)::int AS cobros, SUM(ajustes)::int AS ajustes FROM (
           SELECT to_char(fecha, 'YYYY-MM') AS mes, 1 AS salidas, 0 AS facturas, 0 AS cobros, 0 AS ajustes FROM salidas WHERE estado = 'vigente'
           UNION ALL SELECT to_char(fecha, 'YYYY-MM'), 0, 1, 0, 0 FROM facturas WHERE estado = 'vigente'
           UNION ALL SELECT to_char(fecha, 'YYYY-MM'), 0, 0, 1, 0 FROM cobros WHERE estado = 'vigente'
           UNION ALL SELECT to_char(fecha, 'YYYY-MM'), 0, 0, 0, 1 FROM movimientos_inventario WHERE tipo = 'ajuste'
         ) t WHERE mes >= $1 GROUP BY mes`,
        [meses.at(-1)],
      ) as Promise<{ mes: string; salidas: number; facturas: number; cobros: number; ajustes: number }[]>,
    ]);
    const porMes = new Map(conteos.map((c) => [c.mes, c]));
    return meses.map((mes) => {
      const c = porMes.get(mes);
      return {
        mes,
        terminado: mes < actual,
        cierre: cierres.find((x) => x.mes === mes) ?? null,
        salidas: c?.salidas ?? 0,
        facturas: c?.facturas ?? 0,
        cobros: c?.cobros ?? 0,
        ajustes: c?.ajustes ?? 0,
      };
    });
  }

  /** Cierra un mes que ya terminó y guarda su control mensual, para que nada lo mueva después. */
  async cerrar(mes: string, nota: string | undefined, usuario: Usuario): Promise<CierreMes> {
    if (mes >= hoyGuatemala().slice(0, 7)) {
      throw new BadRequestException(`${nombreMes(mes)} todavía no ha terminado: solo se cierran meses pasados`);
    }
    const posterior = await this.ultimoCerrado();
    if (posterior && posterior > mes) throw new ConflictException(`${nombreMes(mes)} ya quedó cerrado al cerrar ${nombreMes(posterior)}`);
    const control = await this.control.calcularAlDia(mes);
    try {
      await this.repo.insert({ mes, control: control as object, nota: nota?.trim() || null, cerradoPor: { id: usuario.id } });
    } catch (error) {
      if (error instanceof QueryFailedError && (error.driverError as { code?: string }).code === PG_UNIQUE_VIOLATION) {
        throw new ConflictException(`${nombreMes(mes)} ya estaba cerrado`);
      }
      throw error;
    }
    return this.repo.findOneOrFail({ where: { mes } });
  }

  private async ultimoCerrado(): Promise<string | null> {
    const [ultimo] = await this.repo.find({ select: { mes: true }, loadEagerRelations: false, order: { mes: 'DESC' }, take: 1 });
    return ultimo?.mes ?? null;
  }

  /** Reabre un mes cerrado para corregirlo (el último cerrado: los siguientes parten de él). Queda en la bitácora. */
  async reabrir(mes: string): Promise<{ mes: string }> {
    const ultimo = await this.ultimoCerrado();
    if (ultimo && ultimo > mes) {
      throw new ConflictException(`Para reabrir ${nombreMes(mes)} primero hay que reabrir ${nombreMes(ultimo)}: sus números parten de él`);
    }
    const r = await this.repo.delete({ mes });
    if (!r.affected) throw new NotFoundException(`${nombreMes(mes)} no está cerrado`);
    return { mes };
  }
}
