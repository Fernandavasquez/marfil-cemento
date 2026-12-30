import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { exigirMesAbierto } from '../common/cierres.js';
import { validarFecha } from '../common/fechas.js';
import { textoSalida } from '../common/salidas-facturadas.js';
import type { Usuario } from '../usuarios/entities/usuario.entity.js';
import type { CreateMovimientoBancoDto, FiltroMovimientosBancoDto } from './dto/movimiento-banco.dto.js';
import { Banco } from './entities/banco.entity.js';
import { MovimientoBanco, TipoMovimientoBanco } from './entities/movimiento-banco.entity.js';
import { armarLibro, recortarLibro, saldoFinal, type FilaLibro, type MovimientoLibro, type TipoLibro } from './libro.js';

export type BancoConSaldo = Banco & {
  /** Null mientras no se ha anotado cuánto hay en la cuenta. */
  saldo: number | null;
};

export interface HistorialBanco {
  banco: BancoConSaldo;
  saldoAnterior: number | null;
  saldoFinal: number | null;
  /** Del más antiguo al más reciente. */
  movimientos: MovimientoLibro[];
}

interface FilaBruta {
  id: string;
  banco_id: string;
  tipo: TipoLibro;
  fecha: string;
  creado_en: Date;
  monto: string;
  documento: string | null;
  salida: number | null;
  detalle: string | null;
  referencia: string | null;
  interes: string | null;
  usuario: string | null;
  anulado: boolean;
  motivo: string | null;
}

@Injectable()
export class MovimientosBancoService {
  constructor(
    @InjectRepository(Banco) private readonly bancosRepo: Repository<Banco>,
    @InjectRepository(MovimientoBanco) private readonly movimientosRepo: Repository<MovimientoBanco>,
  ) {}

  /** Todos los bancos con su saldo de hoy. */
  async bancosConSaldo(): Promise<BancoConSaldo[]> {
    const [bancos, filas] = await Promise.all([this.bancosRepo.find({ order: { nombre: 'ASC' } }), this.filas()]);
    return bancos.map((b) => ({ ...b, saldo: saldoFinal(armarLibro(filas.filter((f) => f.bancoId === b.id))) }));
  }

  /** Cada cambio del saldo de una cuenta. El saldo se calcula con todo; las fechas solo recortan lo que se ve. */
  async historial(bancoId: string, filtro: FiltroMovimientosBancoDto = {}): Promise<HistorialBanco> {
    const { desde, hasta } = filtro;
    if (desde && hasta && desde > hasta) throw new BadRequestException('La fecha "desde" es posterior a "hasta"');
    const banco = await this.exigirBanco(bancoId);
    const libro = armarLibro(await this.filas(bancoId));
    return { banco: { ...banco, saldo: saldoFinal(libro) }, ...recortarLibro(libro, desde, hasta) };
  }

  async registrar(bancoId: string, dto: CreateMovimientoBancoDto, usuario: Usuario) {
    validarFecha(dto.fecha, 'del movimiento');
    const banco = await this.exigirBanco(bancoId);
    if (!banco.activo) throw new BadRequestException(`El banco ${banco.nombre} está desactivado`);
    const concepto = dto.concepto?.trim() || null;
    if (dto.tipo !== TipoMovimientoBanco.SALDO) {
      if (dto.monto <= 0) throw new BadRequestException('El monto debe ser mayor que cero');
      if (!concepto) throw new BadRequestException('Escribe de qué es el movimiento');
    }
    await exigirMesAbierto(this.bancosRepo.manager, dto.fecha, 'mover el saldo de los bancos en él');
    const { id } = await this.movimientosRepo.save(
      this.movimientosRepo.create({
        banco: { id: bancoId },
        tipo: dto.tipo,
        fecha: dto.fecha,
        monto: dto.monto,
        concepto,
        documento: dto.documento?.trim() || null,
        registradoPor: { id: usuario.id },
      }),
    );
    return { id, nombre: banco.nombre, tipo: dto.tipo, monto: dto.monto };
  }

  /** Anula un movimiento anotado a mano: se conserva con su motivo y deja de contar. */
  async anular(bancoId: string, id: string, motivo: string, usuario: Usuario) {
    const texto = motivo.trim();
    if (!texto) throw new BadRequestException('Escribe el motivo de la anulación');
    const banco = await this.exigirBanco(bancoId);
    const mov = await this.movimientosRepo.findOneBy({ id, banco: { id: bancoId } });
    if (!mov) throw new NotFoundException('El movimiento no existe');
    await exigirMesAbierto(this.bancosRepo.manager, mov.fecha, 'anular movimientos de banco en él');
    const resultado = await this.movimientosRepo.update(
      { id, anuladoEn: IsNull() },
      { anuladoEn: new Date(), motivoAnulacion: texto, anuladoPor: { id: usuario.id } },
    );
    if (!resultado.affected) throw new ConflictException('El movimiento ya estaba anulado');
    return { id, nombre: banco.nombre, tipo: mov.tipo, monto: mov.monto };
  }

  private async exigirBanco(id: string): Promise<Banco> {
    const banco = await this.bancosRepo.findOneBy({ id });
    if (!banco) throw new NotFoundException(`Banco ${id} no encontrado`);
    return banco;
  }

  /**
   * Lo anotado a mano, los pedidos que se pagaron con la cuenta (los de abasto, hasta que se paga
   * su factura y con el interés) y los cobros que entraron a ella.
   */
  private async filas(bancoId: string | null = null): Promise<FilaLibro[]> {
    const filas = (await this.bancosRepo.manager.query(
      `SELECT m.id, m.banco_id, m.tipo, to_char(m.fecha, 'YYYY-MM-DD') AS fecha, m.creado_en, m.monto,
              NULL AS documento, NULL::int AS salida, m.concepto AS detalle, m.documento AS referencia, NULL::numeric AS interes, u.nombre AS usuario,
              m.anulado_en IS NOT NULL AS anulado, m.motivo_anulacion AS motivo
       FROM movimientos_banco m LEFT JOIN usuarios u ON u.id = m.registrado_por_id
       WHERE $1::uuid IS NULL OR m.banco_id = $1
       UNION ALL
       SELECT n.id, n.banco_id, 'pedido', to_char(n.fecha_pedido, 'YYYY-MM-DD'), n.creado_en, n.total,
              n.numero_pedido, NULL, n.proveedor, n.autorizacion, NULL, u.nombre, false, NULL
       FROM notas_entrada n LEFT JOIN usuarios u ON u.id = n.registrado_por_id
       WHERE n.banco_id IS NOT NULL AND n.forma_pago <> 'abasto' AND ($1::uuid IS NULL OR n.banco_id = $1)
       UNION ALL
       SELECT n.id, n.pago_banco_id, 'pedido', to_char(n.pago_fecha, 'YYYY-MM-DD'), n.pagado_en, n.total + COALESCE(n.pago_interes, 0),
              n.numero_pedido, NULL,
              concat_ws(' · ', 'Abasto', 'Factura ' || n.factura_numero),
              COALESCE(n.pago_referencia, n.factura_numero), n.pago_interes, u.nombre, false, NULL
       FROM notas_entrada n LEFT JOIN usuarios u ON u.id = n.pagado_por_id
       WHERE n.pagado_en IS NOT NULL AND ($1::uuid IS NULL OR n.pago_banco_id = $1)
       UNION ALL
       SELECT co.id, co.banco_id, 'cobro', to_char(co.fecha, 'YYYY-MM-DD'), co.creado_en, co.monto,
              CASE WHEN f.serie <> '' THEN f.serie || '-' || f.numero ELSE f.numero END, s.numero,
              c.nombre, co.referencia, NULL, u.nombre, co.estado = 'anulado', co.motivo_anulacion
       FROM cobros co LEFT JOIN facturas f ON f.id = co.factura_id LEFT JOIN salidas s ON s.id = co.salida_id
       LEFT JOIN clientes c ON c.id = COALESCE(f.cliente_id, s.cliente_id) LEFT JOIN usuarios u ON u.id = co.registrado_por_id
       WHERE co.banco_id IS NOT NULL AND ($1::uuid IS NULL OR co.banco_id = $1)`,
      [bancoId],
    )) as FilaBruta[];
    return filas.map((f) => ({
      id: f.id,
      bancoId: f.banco_id,
      tipo: f.tipo,
      fecha: f.fecha,
      creadoEn: f.creado_en,
      monto: Number(f.monto),
      documento: f.salida === null ? f.documento : textoSalida(Number(f.salida)),
      detalle: f.detalle || null,
      referencia: f.referencia || null,
      interes: f.interes === null ? null : Number(f.interes),
      usuario: f.usuario,
      anulado: f.anulado,
      motivoAnulacion: f.motivo,
    }));
  }
}
