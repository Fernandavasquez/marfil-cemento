import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Banco } from '../bancos/entities/banco.entity.js';
import { hoyGuatemala, validarFecha } from '../common/fechas.js';
import { EstadoFactura, Factura } from '../facturas/entities/factura.entity.js';
import { textoFactura } from '../facturas/facturas.service.js';
import type { Usuario } from '../usuarios/entities/usuario.entity.js';
import { armarCuentas, errorMonto, type CuentasPorCobrar, type FilaCuenta } from './calculo.js';
import type { CreateCobroDto } from './dto/create-cobro.dto.js';
import type { FiltroCobrosDto, FiltroCuentasDto } from './dto/filtro-cobros.dto.js';
import { Cobro, EstadoCobro, FormaCobro } from './entities/cobro.entity.js';

@Injectable()
export class CobrosService {
  constructor(
    @InjectRepository(Cobro)
    private readonly cobrosRepo: Repository<Cobro>,
  ) {}

  /** Registra un pago o abono. Bloquea la factura para que dos cobros a la vez no pasen del saldo. */
  async create(dto: CreateCobroDto, usuario: Usuario): Promise<Cobro> {
    validarFecha(dto.fecha, 'del cobro');
    const id = await this.cobrosRepo.manager.transaction(async (manager) => {
      const factura = await manager.findOne(Factura, {
        where: { id: dto.facturaId },
        lock: { mode: 'pessimistic_write' },
        loadEagerRelations: false,
      });
      if (!factura) throw new NotFoundException('La factura no existe');
      if (factura.estado !== EstadoFactura.VIGENTE) {
        throw new ConflictException(`La factura ${textoFactura(factura)} está anulada`);
      }
      if (dto.fecha < factura.fecha) {
        throw new BadRequestException('La fecha del cobro no puede ser anterior a la de la factura');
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
        `SELECT COALESCE(SUM(monto), 0) AS pagado FROM cobros WHERE factura_id = $1 AND estado = 'vigente'`,
        [factura.id],
      )) as { pagado: string }[];
      const error = errorMonto(dto.monto, factura.total, Number(pagado));
      if (error) throw new BadRequestException(`${error}: factura ${textoFactura(factura)}`);

      const cobro = await manager.save(
        manager.create(Cobro, {
          factura: { id: factura.id },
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
    });
    return this.findOne(id);
  }

  /** Cobros más recientes primero, con su factura y cliente. */
  findAll(filtro: FiltroCobrosDto = {}): Promise<Cobro[]> {
    const q = this.cobrosRepo
      .createQueryBuilder('c')
      .leftJoinAndSelect('c.banco', 'banco')
      .leftJoinAndSelect('c.registradoPor', 'registradoPor')
      .leftJoinAndSelect('c.anuladoPor', 'anuladoPor')
      .innerJoinAndSelect('c.factura', 'factura')
      .innerJoinAndSelect('factura.cliente', 'cliente')
      .orderBy('c.fecha', 'DESC')
      .addOrderBy('c.creadoEn', 'DESC');
    if (filtro.clienteId) q.andWhere('cliente.id = :cliente', { cliente: filtro.clienteId });
    if (filtro.facturaId) q.andWhere('factura.id = :factura', { factura: filtro.facturaId });
    if (filtro.estado) q.andWhere('c.estado = :estado', { estado: filtro.estado });
    if (filtro.desde) q.andWhere('c.fecha >= :desde', { desde: filtro.desde });
    if (filtro.hasta) q.andWhere('c.fecha <= :hasta', { hasta: filtro.hasta });
    return q.getMany();
  }

  async findOne(id: string): Promise<Cobro> {
    const [cobro] = await this.cobrosRepo
      .createQueryBuilder('c')
      .leftJoinAndSelect('c.banco', 'banco')
      .leftJoinAndSelect('c.registradoPor', 'registradoPor')
      .leftJoinAndSelect('c.anuladoPor', 'anuladoPor')
      .innerJoinAndSelect('c.factura', 'factura')
      .innerJoinAndSelect('factura.cliente', 'cliente')
      .where('c.id = :id', { id })
      .getMany();
    if (!cobro) throw new NotFoundException('El cobro no existe');
    return cobro;
  }

  /** Anula el cobro: se conserva con su motivo y el saldo de la factura vuelve a subir. */
  async anular(id: string, motivo: string, usuario: Usuario): Promise<Cobro> {
    await this.findOne(id);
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
   * Facturas vigentes con saldo a la fecha de corte, por cliente y por antigüedad
   * (días desde la fecha de la factura). Solo cuentan los cobros hasta el corte.
   */
  async cuentasPorCobrar(filtro: FiltroCuentasDto = {}): Promise<CuentasPorCobrar> {
    const corte = filtro.corte ?? hoyGuatemala();
    const filas = (await this.cobrosRepo.manager.query(
      `SELECT c.id AS cliente_id, c.nombre AS cliente_nombre, c.nit AS cliente_nit,
              f.id AS factura_id, f.serie, f.numero, to_char(f.fecha, 'YYYY-MM-DD') AS fecha, f.total,
              COALESCE((SELECT SUM(co.monto) FROM cobros co
                        WHERE co.factura_id = f.id AND co.estado = 'vigente' AND co.fecha <= $1), 0) AS pagado
       FROM facturas f JOIN clientes c ON c.id = f.cliente_id
       WHERE f.estado = 'vigente' AND f.fecha <= $1 AND ($2::uuid IS NULL OR c.id = $2)`,
      [corte, filtro.clienteId ?? null],
    )) as FilaCuenta[];
    return armarCuentas(filas, corte);
  }
}
