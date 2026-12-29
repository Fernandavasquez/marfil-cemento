import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, type EntityManager } from 'typeorm';
import { Banco } from '../bancos/entities/banco.entity.js';
import { hoyGuatemala, validarFecha } from '../common/fechas.js';
import { exigirMesAbierto } from '../common/cierres.js';
import { textoSalida } from '../common/salidas-facturadas.js';
import { EstadoFactura, Factura } from '../facturas/entities/factura.entity.js';
import { FacturasService, textoFactura } from '../facturas/facturas.service.js';
import type { ClienteResumen } from '../facturas/resumen.js';
import { EstadoSalida, Salida } from '../salidas/entities/salida.entity.js';
import { ClientesService } from '../clientes/clientes.service.js';
import type { Usuario } from '../usuarios/entities/usuario.entity.js';
import {
  armarCuentas,
  armarEstadoCuenta,
  errorMonto,
  type CuentaCliente,
  type CuentasPorCobrar,
  type EstadoCuentaMovimientos,
  type FilaCuenta,
  type MovimientoCuenta,
  type TipoDocumento,
} from './calculo.js';
import type { CreateCobroDto } from './dto/create-cobro.dto.js';
import type { FiltroCobrosDto, FiltroCuentasDto, FiltroEstadoCuentaDto } from './dto/filtro-cobros.dto.js';
import { Cobro, EstadoCobro, FormaCobro } from './entities/cobro.entity.js';

const TEXTO_FORMA: Record<FormaCobro, string> = {
  [FormaCobro.EFECTIVO]: 'Efectivo',
  [FormaCobro.DEPOSITO]: 'Depósito',
  [FormaCobro.TRANSFERENCIA]: 'Transferencia',
  [FormaCobro.CHEQUE]: 'Cheque',
};

export interface EstadoCuenta extends EstadoCuentaMovimientos {
  cliente: { id: string; nombre: string; nit: string; direccion: string | null; telefono: string | null };
  desde: string;
  hasta: string;
  /** Facturas y salidas sin factura con saldo al día "hasta", con su antigüedad. */
  pendientes: CuentaCliente | null;
  /** Despachado contra facturado en el periodo, por materia prima. */
  despacho: ClienteResumen | null;
}

/** Lo que se está pagando, ya bloqueado. */
export interface Documento {
  tipo: TipoDocumento;
  id: string;
  /** "A-12" o "S-000001". */
  texto: string;
  fecha: string;
  total: number;
}

/** El texto de una fila de factura o salida: "A-12", "S-000001". */
const textoDocumento = (f: { tipo: TipoDocumento; serie: string; numero: string }) =>
  f.tipo === 'salida' ? textoSalida(Number(f.numero)) : textoFactura(f);

@Injectable()
export class CobrosService {
  constructor(
    @InjectRepository(Cobro)
    private readonly cobrosRepo: Repository<Cobro>,
    private readonly facturas: FacturasService,
    private readonly clientes: ClientesService,
  ) {}

  /** Bloquea la factura, o la salida sin factura, que se va a pagar. */
  private async bloquearDocumento(manager: EntityManager, dto: CreateCobroDto): Promise<Documento> {
    if (!!dto.facturaId === !!dto.salidaId) throw new BadRequestException('Elige la factura o la salida que se paga (solo una)');
    const lock = { mode: 'pessimistic_write' } as const;
    if (dto.facturaId) {
      const f = await manager.findOne(Factura, { where: { id: dto.facturaId }, lock, loadEagerRelations: false });
      if (!f) throw new NotFoundException('La factura no existe');
      if (f.estado !== EstadoFactura.VIGENTE) throw new ConflictException(`La factura ${textoFactura(f)} está anulada`);
      return { tipo: 'factura', id: f.id, texto: textoFactura(f), fecha: f.fecha, total: f.total };
    }
    const s = await manager.findOne(Salida, { where: { id: dto.salidaId }, lock, loadEagerRelations: false });
    if (!s) throw new NotFoundException('La salida no existe');
    const texto = textoSalida(s.numero);
    if (s.estado !== EstadoSalida.VIGENTE) throw new ConflictException(`La salida ${texto} está anulada`);
    if (s.conFactura) throw new ConflictException(`La salida ${texto} es con factura: registra el cobro a su factura`);
    const [suma] = (await manager.query(`SELECT SUM(subtotal) AS total FROM salidas_lineas WHERE salida_id = $1`, [s.id])) as { total: string | null }[];
    return { tipo: 'salida', id: s.id, texto, fecha: s.fecha, total: Number(suma?.total ?? 0) };
  }

  /** Registra un pago o abono. Bloquea la factura o salida para que dos cobros a la vez no pasen del saldo. */
  async create(dto: CreateCobroDto, usuario: Usuario): Promise<Cobro> {
    validarFecha(dto.fecha, 'del cobro');
    const id = await this.cobrosRepo.manager.transaction(async (manager) => {
      const doc = await this.bloquearDocumento(manager, dto);
      return this.registrar(manager, doc, dto, usuario);
    });
    return this.findOne(id);
  }

  /** Guarda el pago de un documento ya bloqueado (o recién creado en la misma transacción). Devuelve su id. */
  async registrar(
    manager: EntityManager,
    doc: Documento,
    dto: Omit<CreateCobroDto, 'facturaId' | 'salidaId'>,
    usuario: Usuario,
  ): Promise<string> {
    await exigirMesAbierto(manager, dto.fecha, 'registrar cobros en él');
    if (dto.fecha < doc.fecha) {
      throw new BadRequestException(`La fecha del cobro no puede ser anterior a la de la ${doc.tipo}`);
    }

    let banco: Banco | null = null;
    if (dto.bancoId) {
      banco = await manager.findOne(Banco, { where: { id: dto.bancoId } });
      if (!banco) throw new BadRequestException('El banco no existe');
    }
    if ((dto.forma === FormaCobro.DEPOSITO || dto.forma === FormaCobro.TRANSFERENCIA) && !banco) {
      throw new BadRequestException('Elige el banco donde entró el pago');
    }

    const [{ pagado }] = (await manager.query(
      `SELECT COALESCE(SUM(monto), 0) AS pagado FROM cobros WHERE ${doc.tipo}_id = $1 AND estado = 'vigente'`,
      [doc.id],
    )) as { pagado: string }[];
    const error = errorMonto(dto.monto, doc.total, Number(pagado), doc.tipo);
    if (error) throw new BadRequestException(`${error}: ${doc.tipo} ${doc.texto}`);

    const cobro = await manager.save(
      manager.create(Cobro, {
        [doc.tipo]: { id: doc.id },
        fecha: dto.fecha,
        monto: dto.monto,
        forma: dto.forma,
        banco,
        referencia: dto.referencia?.trim() || null,
        observaciones: dto.observaciones?.trim() || null,
        registradoPor: { id: usuario.id },
      }),
    );
    return cobro.id;
  }

  /** Cobros más recientes primero, con su factura (o su salida sin factura) y cliente. */
  findAll(filtro: FiltroCobrosDto = {}): Promise<Cobro[]> {
    const q = this.consulta()
      .orderBy('c.fecha', 'DESC')
      .addOrderBy('c.creadoEn', 'DESC');
    if (filtro.clienteId) q.andWhere('(cliente.id = :cliente OR clienteSalida.id = :cliente)', { cliente: filtro.clienteId });
    if (filtro.facturaId) q.andWhere('factura.id = :factura', { factura: filtro.facturaId });
    if (filtro.salidaId) q.andWhere('salida.id = :salida', { salida: filtro.salidaId });
    if (filtro.estado) q.andWhere('c.estado = :estado', { estado: filtro.estado });
    if (filtro.desde) q.andWhere('c.fecha >= :desde', { desde: filtro.desde });
    if (filtro.hasta) q.andWhere('c.fecha <= :hasta', { hasta: filtro.hasta });
    return q.getMany();
  }

  private consulta() {
    return this.cobrosRepo
      .createQueryBuilder('c')
      .leftJoinAndSelect('c.banco', 'banco')
      .leftJoinAndSelect('c.registradoPor', 'registradoPor')
      .leftJoinAndSelect('c.anuladoPor', 'anuladoPor')
      .leftJoinAndSelect('c.factura', 'factura')
      .leftJoinAndSelect('factura.cliente', 'cliente')
      .leftJoinAndSelect('c.salida', 'salida')
      .leftJoinAndSelect('salida.cliente', 'clienteSalida');
  }

  async findOne(id: string): Promise<Cobro> {
    const [cobro] = await this.consulta().where('c.id = :id', { id }).getMany();
    if (!cobro) throw new NotFoundException('El cobro no existe');
    return cobro;
  }

  /** Anula el cobro: se conserva con su motivo y el saldo vuelve a subir. */
  async anular(id: string, motivo: string, usuario: Usuario): Promise<Cobro> {
    const cobro = await this.findOne(id);
    await exigirMesAbierto(this.cobrosRepo.manager, cobro.fecha, 'anular sus cobros');
    const texto = motivo.trim();
    if (!texto) throw new BadRequestException('Escribe el motivo de la anulación');
    const resultado = await this.cobrosRepo.update(
      { id, estado: EstadoCobro.VIGENTE },
      { estado: EstadoCobro.ANULADO, motivoAnulacion: texto, anuladoEn: new Date(), anuladoPor: { id: usuario.id } },
    );
    if (!resultado.affected) throw new ConflictException('El cobro ya estaba anulado');
    return this.findOne(id);
  }

  /**
   * Facturas vigentes y salidas sin factura con saldo a la fecha de corte, por cliente y por
   * antigüedad (días desde la fecha de la factura o la salida). Solo cuentan los cobros hasta el corte.
   */
  async cuentasPorCobrar(filtro: FiltroCuentasDto = {}): Promise<CuentasPorCobrar> {
    const corte = filtro.corte ?? hoyGuatemala();
    const filas = (await this.cobrosRepo.manager.query(
      `SELECT c.id AS cliente_id, c.nombre AS cliente_nombre, c.nit AS cliente_nit,
              'factura' AS tipo, f.id AS documento_id, f.serie, f.numero, to_char(f.fecha, 'YYYY-MM-DD') AS fecha, f.total,
              COALESCE((SELECT SUM(co.monto) FROM cobros co
                        WHERE co.factura_id = f.id AND co.estado = 'vigente' AND co.fecha <= $1), 0) AS pagado
       FROM facturas f JOIN clientes c ON c.id = f.cliente_id
       WHERE f.estado = 'vigente' AND f.fecha <= $1 AND ($2::uuid IS NULL OR c.id = $2)
       UNION ALL
       SELECT c.id, c.nombre, c.nit, 'salida', s.id, 'S', s.numero::text, to_char(s.fecha, 'YYYY-MM-DD'),
              (SELECT COALESCE(SUM(l.subtotal), 0) FROM salidas_lineas l WHERE l.salida_id = s.id),
              COALESCE((SELECT SUM(co.monto) FROM cobros co
                        WHERE co.salida_id = s.id AND co.estado = 'vigente' AND co.fecha <= $1), 0)
       FROM salidas s JOIN clientes c ON c.id = s.cliente_id
       WHERE s.estado = 'vigente' AND NOT s.con_factura AND s.fecha <= $1 AND ($2::uuid IS NULL OR c.id = $2)`,
      [corte, filtro.clienteId ?? null],
    )) as FilaCuenta[];
    // El número de la salida, como se muestra: serie "S" y "000001".
    return armarCuentas(
      filas.map((f) => (f.tipo === 'salida' ? { ...f, numero: textoSalida(Number(f.numero)).slice(2) } : f)),
      corte,
    );
  }

  /** Estado de cuenta del cliente en un periodo: saldo anterior, facturas y salidas sin factura, cobros y saldo final. */
  async estadoCuenta(filtro: FiltroEstadoCuentaDto): Promise<EstadoCuenta> {
    const { clienteId, desde, hasta } = filtro;
    if (desde > hasta) throw new BadRequestException('La fecha "desde" es posterior a "hasta"');
    const cliente = await this.clientes.findOne(clienteId);
    const m = this.cobrosRepo.manager;
    const [[anterior], cargos, cobros, cuentas, resumen] = await Promise.all([
      m.query(
        `SELECT
           COALESCE((SELECT SUM(total) FROM facturas WHERE cliente_id = $1 AND estado = 'vigente' AND fecha < $2), 0)
         + COALESCE((SELECT SUM(l.subtotal) FROM salidas s JOIN salidas_lineas l ON l.salida_id = s.id
                     WHERE s.cliente_id = $1 AND s.estado = 'vigente' AND NOT s.con_factura AND s.fecha < $2), 0)
         - COALESCE((SELECT SUM(co.monto) FROM cobros co JOIN facturas f ON f.id = co.factura_id
                     WHERE f.cliente_id = $1 AND f.estado = 'vigente' AND co.estado = 'vigente' AND co.fecha < $2), 0)
         - COALESCE((SELECT SUM(co.monto) FROM cobros co JOIN salidas s ON s.id = co.salida_id
                     WHERE s.cliente_id = $1 AND co.estado = 'vigente' AND co.fecha < $2), 0) AS saldo`,
        [clienteId, desde],
      ) as Promise<{ saldo: string }[]>,
      m.query(
        `SELECT 'factura' AS tipo, to_char(fecha, 'YYYY-MM-DD') AS fecha, serie, numero, total, observaciones FROM facturas
         WHERE cliente_id = $1 AND estado = 'vigente' AND fecha BETWEEN $2 AND $3
         UNION ALL
         SELECT 'salida', to_char(s.fecha, 'YYYY-MM-DD'), '', s.numero::text,
                (SELECT COALESCE(SUM(l.subtotal), 0) FROM salidas_lineas l WHERE l.salida_id = s.id), s.observaciones
         FROM salidas s
         WHERE s.cliente_id = $1 AND s.estado = 'vigente' AND NOT s.con_factura AND s.fecha BETWEEN $2 AND $3`,
        [clienteId, desde, hasta],
      ) as Promise<{ tipo: TipoDocumento; fecha: string; serie: string; numero: string; total: string; observaciones: string | null }[]>,
      m.query(
        `SELECT to_char(co.fecha, 'YYYY-MM-DD') AS fecha, co.monto, co.forma, co.referencia, b.nombre AS banco,
                CASE WHEN f.id IS NULL THEN 'salida' ELSE 'factura' END AS tipo,
                COALESCE(f.serie, '') AS serie, COALESCE(f.numero, s.numero::text) AS numero, COALESCE(s.con_factura, false) AS anticipo
         FROM cobros co LEFT JOIN facturas f ON f.id = co.factura_id AND f.estado = 'vigente'
         LEFT JOIN salidas s ON s.id = co.salida_id LEFT JOIN bancos b ON b.id = co.banco_id
         WHERE (f.cliente_id = $1 OR s.cliente_id = $1) AND co.estado = 'vigente' AND co.fecha BETWEEN $2 AND $3`,
        [clienteId, desde, hasta],
      ) as Promise<{ tipo: TipoDocumento; fecha: string; monto: string; forma: FormaCobro; referencia: string | null; banco: string | null; serie: string; numero: string; anticipo: boolean }[]>,
      this.cuentasPorCobrar({ corte: hasta, clienteId }),
      this.facturas.resumenClientes({ clienteId, desde, hasta }),
    ]);
    const movimientos: Omit<MovimientoCuenta, 'saldo'>[] = [
      ...cargos.map((f) => ({
        fecha: f.fecha,
        tipo: f.tipo,
        documento: textoDocumento(f),
        detalle: [f.tipo === 'salida' ? 'Venta sin factura' : 'Factura', f.observaciones].filter(Boolean).join(' · '),
        cargo: Number(f.total),
        abono: 0,
      })),
      ...cobros.map((c) => ({
        fecha: c.fecha,
        tipo: 'cobro' as const,
        documento: textoDocumento(c),
        detalle: [`${c.anticipo ? 'Anticipo' : 'Pago'} · ${TEXTO_FORMA[c.forma]}`, c.banco, c.referencia ? `N.º ${c.referencia}` : null].filter(Boolean).join(' · '),
        cargo: 0,
        abono: Number(c.monto),
      })),
    ];
    return {
      cliente: { id: cliente.id, nombre: cliente.nombre, nit: cliente.nit, direccion: cliente.direccion ?? null, telefono: cliente.telefono ?? null },
      desde,
      hasta,
      ...armarEstadoCuenta(Math.round(Number(anterior?.saldo ?? 0) * 100) / 100, movimientos),
      pendientes: cuentas.clientes[0] ?? null,
      despacho: resumen.clientes[0] ?? null,
    };
  }
}
