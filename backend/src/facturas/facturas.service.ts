import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Between,
  LessThanOrEqual,
  MoreThanOrEqual,
  QueryFailedError,
  Repository,
  type FindOptionsWhere,
} from 'typeorm';
import { ClientesService } from '../clientes/clientes.service.js';
import { saldoFactura } from '../cobros/calculo.js';
import { calcularSubtotal, calcularTotal, quetzales } from '../common/dinero.js';
import { validarFecha } from '../common/fechas.js';
import type { Producto } from '../productos/entities/producto.entity.js';
import { ProductosService } from '../productos/productos.service.js';
import type { Usuario } from '../usuarios/entities/usuario.entity.js';
import type { CreateFacturaDto } from './dto/create-factura.dto.js';
import type { FiltroFacturasDto } from './dto/filtro-facturas.dto.js';
import type { FiltroResumenDto } from './dto/filtro-resumen.dto.js';
import { armarResumen, type FilaResumenBruta, type ResumenFacturacion } from './resumen.js';
import { FacturaLinea } from './entities/factura-linea.entity.js';
import { EstadoFactura, Factura } from './entities/factura.entity.js';

const PG_UNIQUE_VIOLATION = '23505';

/** Mayúsculas y sin espacios: "a 1" y "A1" son la misma serie. */
const limpiarCodigo = (texto: string | undefined) => (texto ?? '').toUpperCase().replace(/\s+/g, '');

/** "A1-123" o solo "123" si no hay serie. */
export const textoFactura = (f: Pick<Factura, 'serie' | 'numero'>) => (f.serie ? `${f.serie}-${f.numero}` : f.numero);

@Injectable()
export class FacturasService {
  constructor(
    @InjectRepository(Factura)
    private readonly facturasRepo: Repository<Factura>,
    private readonly clientes: ClientesService,
    private readonly productos: ProductosService,
  ) {}

  async create(dto: CreateFacturaDto, usuario: Usuario): Promise<Factura> {
    validarFecha(dto.fecha, 'de la factura');
    const serie = limpiarCodigo(dto.serie);
    const numero = limpiarCodigo(dto.numero);
    if (!numero) throw new BadRequestException('Ingresa el número de factura');

    const cliente = await this.clientes.findOne(dto.clienteId);
    if (!cliente.activo) throw new BadRequestException(`El cliente ${cliente.nombre} está desactivado`);

    const vistos = new Set<string>();
    const productos: Producto[] = [];
    for (const linea of dto.lineas) {
      const producto = await this.productos.findOne(linea.productoId);
      if (vistos.has(producto.id)) {
        throw new BadRequestException(`${producto.nombre} está repetida: súmala en una sola línea`);
      }
      if (!producto.activo) throw new BadRequestException(`${producto.nombre} está desactivada`);
      vistos.add(producto.id);
      productos.push(producto);
    }

    const lineas = dto.lineas.map((l, i) =>
      Object.assign(new FacturaLinea(), {
        orden: i + 1,
        producto: productos[i],
        cantidad: l.cantidad,
        precioUnitario: l.precioUnitario,
        subtotal: calcularSubtotal(l.cantidad, l.precioUnitario),
      }),
    );

    const existente = await this.facturasRepo.findOne({ where: { serie, numero }, loadEagerRelations: false });
    if (existente) throw new ConflictException(`La factura ${textoFactura({ serie, numero })} ya está registrada`);

    try {
      const factura = await this.facturasRepo.save(
        this.facturasRepo.create({
          serie,
          numero,
          fecha: dto.fecha,
          cliente,
          lineas,
          total: calcularTotal(lineas.map((l) => l.subtotal)),
          observaciones: dto.observaciones?.trim() || null,
          registradoPor: { id: usuario.id },
        }),
      );
      return this.findOne(factura.id);
    } catch (error) {
      // Dos personas registrando el mismo número a la vez.
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string }).code === PG_UNIQUE_VIOLATION
      ) {
        throw new ConflictException(`La factura ${textoFactura({ serie, numero })} ya está registrada`);
      }
      throw error;
    }
  }

  /** Facturas más recientes primero. */
  findAll(filtro: FiltroFacturasDto = {}): Promise<Factura[]> {
    const where: FindOptionsWhere<Factura> = {};
    if (filtro.clienteId) where.cliente = { id: filtro.clienteId };
    if (filtro.estado) where.estado = filtro.estado;
    if (filtro.desde && filtro.hasta) where.fecha = Between(filtro.desde, filtro.hasta);
    else if (filtro.desde) where.fecha = MoreThanOrEqual(filtro.desde);
    else if (filtro.hasta) where.fecha = LessThanOrEqual(filtro.hasta);
    return this.facturasRepo
      .find({
        where,
        order: { fecha: 'DESC', creadoEn: 'DESC', lineas: { orden: 'ASC' } },
      })
      .then((facturas) => this.conPagos(facturas));
  }

  /** Agrega a cada factura lo pagado (cobros vigentes) y su saldo. */
  private async conPagos(facturas: Factura[]): Promise<Factura[]> {
    if (!facturas.length) return facturas;
    const filas = (await this.facturasRepo.manager.query(
      `SELECT factura_id, SUM(monto) AS pagado FROM cobros
       WHERE estado = 'vigente' AND factura_id = ANY($1::uuid[]) GROUP BY factura_id`,
      [facturas.map((f) => f.id)],
    )) as { factura_id: string; pagado: string }[];
    const pagos = new Map(filas.map((f) => [f.factura_id, Number(f.pagado)]));
    for (const f of facturas) {
      f.pagado = pagos.get(f.id) ?? 0;
      f.saldo = f.estado === EstadoFactura.VIGENTE ? saldoFactura(f.total, f.pagado) : 0;
    }
    return facturas;
  }

  /**
   * Por cliente y materia prima: lo despachado (salidas de bodega) contra lo facturado
   * (facturas vigentes), y lo que falta por facturar. Las facturas no se ligan a una
   * salida en particular: se comparan las cantidades del periodo.
   */
  async resumenClientes(filtro: FiltroResumenDto = {}): Promise<ResumenFacturacion> {
    const desde = filtro.desde ?? null;
    const hasta = filtro.hasta ?? null;
    const cliente = filtro.clienteId ?? null;
    const filas: Record<string, unknown>[] = await this.facturasRepo.manager.query(
      `WITH d AS (
         SELECT s.cliente_id, l.producto_id, SUM(l.cantidad) AS despachado
         FROM salidas s JOIN salidas_lineas l ON l.salida_id = s.id
         WHERE ($1::date IS NULL OR s.fecha >= $1) AND ($2::date IS NULL OR s.fecha <= $2)
           AND ($3::uuid IS NULL OR s.cliente_id = $3)
         GROUP BY 1, 2
       ), f AS (
         SELECT fa.cliente_id, l.producto_id, SUM(l.cantidad) AS facturado, SUM(l.subtotal) AS monto
         FROM facturas fa JOIN facturas_lineas l ON l.factura_id = fa.id
         WHERE fa.estado = 'vigente' AND ($1::date IS NULL OR fa.fecha >= $1) AND ($2::date IS NULL OR fa.fecha <= $2)
           AND ($3::uuid IS NULL OR fa.cliente_id = $3)
         GROUP BY 1, 2
       )
       SELECT c.id AS cliente_id, c.nombre AS cliente_nombre, c.nit AS cliente_nit,
              p.id AS producto_id, p.codigo, p.nombre AS producto_nombre, p.precio_venta,
              COALESCE(d.despachado, 0) AS despachado, COALESCE(f.facturado, 0) AS facturado, COALESCE(f.monto, 0) AS monto
       FROM d FULL JOIN f ON f.cliente_id = d.cliente_id AND f.producto_id = d.producto_id
       JOIN clientes c ON c.id = COALESCE(d.cliente_id, f.cliente_id)
       JOIN productos p ON p.id = COALESCE(d.producto_id, f.producto_id)`,
      [desde, hasta, cliente],
    );
    return armarResumen(
      filas.map(
        (r): FilaResumenBruta => ({
          clienteId: String(r.cliente_id),
          clienteNombre: String(r.cliente_nombre),
          clienteNit: String(r.cliente_nit),
          productoId: String(r.producto_id),
          productoCodigo: String(r.codigo),
          productoNombre: String(r.producto_nombre),
          precioVenta: Number(r.precio_venta),
          despachado: Number(r.despachado),
          facturado: Number(r.facturado),
          montoFacturado: Number(r.monto),
        }),
      ),
    );
  }

  async findOne(id: string): Promise<Factura> {
    const factura = await this.facturasRepo.findOne({ where: { id }, order: { lineas: { orden: 'ASC' } } });
    if (!factura) throw new NotFoundException(`Factura ${id} no encontrada`);
    const [conPago] = await this.conPagos([factura]);
    return conPago!;
  }

  /** Anula la factura: se conserva con su motivo, pero ya no cuenta como facturado. */
  async anular(id: string, motivo: string, usuario: Usuario): Promise<Factura> {
    const factura = await this.findOne(id);
    const texto = motivo.trim();
    if (!texto) throw new BadRequestException('Escribe el motivo de la anulación');
    if (factura.estado === EstadoFactura.VIGENTE && (factura.pagado ?? 0) > 0) {
      throw new ConflictException(
        `La factura ${textoFactura(factura)} tiene cobros por ${quetzales(factura.pagado!)}: anúlalos primero en Cobros a clientes`,
      );
    }
    // Condicional: si dos personas anulan a la vez, solo una gana.
    const resultado = await this.facturasRepo.update(
      { id, estado: EstadoFactura.VIGENTE },
      {
        estado: EstadoFactura.ANULADA,
        motivoAnulacion: texto,
        anuladaEn: new Date(),
        anuladaPor: { id: usuario.id },
      },
    );
    if (!resultado.affected) {
      throw new ConflictException(`La factura ${textoFactura(factura)} ya estaba anulada`);
    }
    return this.findOne(id);
  }
}
