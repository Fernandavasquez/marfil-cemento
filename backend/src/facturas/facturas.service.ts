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
import { calcularSubtotal, calcularTotal } from '../common/dinero.js';
import { validarFecha } from '../common/fechas.js';
import type { Producto } from '../productos/entities/producto.entity.js';
import { ProductosService } from '../productos/productos.service.js';
import type { Usuario } from '../usuarios/entities/usuario.entity.js';
import type { CreateFacturaDto } from './dto/create-factura.dto.js';
import type { FiltroFacturasDto } from './dto/filtro-facturas.dto.js';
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
    return this.facturasRepo.find({
      where,
      order: { fecha: 'DESC', creadoEn: 'DESC', lineas: { orden: 'ASC' } },
    });
  }

  async findOne(id: string): Promise<Factura> {
    const factura = await this.facturasRepo.findOne({ where: { id }, order: { lineas: { orden: 'ASC' } } });
    if (!factura) throw new NotFoundException(`Factura ${id} no encontrada`);
    return factura;
  }

  /** Anula la factura: se conserva con su motivo, pero ya no cuenta como facturado. */
  async anular(id: string, motivo: string, usuario: Usuario): Promise<Factura> {
    const factura = await this.findOne(id);
    const texto = motivo.trim();
    if (!texto) throw new BadRequestException('Escribe el motivo de la anulación');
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
